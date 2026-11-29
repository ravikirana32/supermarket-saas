import { Router } from "express";
import { createHash } from "node:crypto";
import { z } from "zod";
import { QueryTypes } from "sequelize";
import { requireAuth } from "../auth/middleware.js";
import { resolveTenantContext, withTenantTransaction } from "../tenancy/context.js";
import { resolvePosTerminal } from "../pos/middleware.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { sequelize } from "../db/index.js";
import { quotePrice } from "../pricing/service.js";

export const syncRouter = Router();
const envelopeSchema = z.object({
  eventId: z.string().uuid(),
  sequence: z.number().int().positive().safe(),
  eventType: z.string().trim().min(3).max(80).regex(/^[a-z][a-z0-9_.-]+$/),
  schemaVersion: z.number().int().positive().max(100),
  occurredAt: z.string().datetime({ offset: true }),
  payload: z.record(z.unknown()).refine(v => Buffer.byteLength(JSON.stringify(v), "utf8") <= 64_000, "Payload exceeds 64KB")
}).strict();

syncRouter.use(requireAuth, resolveTenantContext, resolvePosTerminal,
  requireTenantPermission("pos.terminal.use"));

syncRouter.get("/sync/offline-snapshot",requireTenantPermission("pos.catalogue.read"),async(req,res,next)=>{
 try{
  const p=z.object({warehouseId:z.string().uuid(),stockLocationId:z.string().uuid(),limit:z.coerce.number().int().min(1).max(100).default(100)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const terminal=req.posTerminal!;
  const context=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query<any>(`
   SELECT s.id AS "storeId",s.currency_code AS "currencyCode",a.state_code AS "stateCode"
   FROM store.stores s
   JOIN store.store_addresses a ON a.store_id=s.id AND a.tenant_id=s.tenant_id AND a.address_type='registered'
   JOIN store.warehouses w ON w.store_id=s.id AND w.tenant_id=s.tenant_id
   JOIN inventory.stock_locations l ON l.warehouse_id=w.id AND l.tenant_id=w.tenant_id
   WHERE s.tenant_id=:tenantId AND s.id=:storeId AND w.id=:warehouseId AND l.id=:stockLocationId
    AND s.status='active' AND w.status='active' AND l.status='active' LIMIT 1`,
   {replacements:{tenantId:req.tenant!.tenantId,storeId:terminal.storeId,warehouseId:p.data.warehouseId,stockLocationId:p.data.stockLocationId},type:QueryTypes.SELECT,transaction:tx}));
  if(!context.length)return res.status(409).json({error:"OFFLINE_SNAPSHOT_LOCATION_NOT_IN_TERMINAL_STORE"});
  const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query<any>(`
   SELECT p.id AS "productId",p.name,v.id AS "variantId",v.sku,v.barcode,v.variant_name AS "variantName",
    GREATEST(0,COALESCE(sb.on_hand-sb.reserved-sb.damaged-sb.quarantined,0))::text AS "availableQuantity"
   FROM catalogue.products p
   JOIN catalogue.product_variants v ON v.product_id=p.id AND v.tenant_id=p.tenant_id AND v.status='active'
   JOIN catalogue.tenant_assortments ta ON ta.tenant_id=p.tenant_id AND ta.product_id=p.id AND ta.is_enabled=true
   LEFT JOIN catalogue.store_assortments sa ON sa.tenant_id=p.tenant_id AND sa.product_id=p.id AND sa.store_id=:storeId
   LEFT JOIN inventory.stock_balances sb ON sb.tenant_id=p.tenant_id AND sb.warehouse_id=:warehouseId
    AND sb.location_id=:stockLocationId AND sb.variant_id=v.id
   WHERE p.tenant_id=:tenantId AND p.status='active' AND COALESCE(sa.is_enabled,true)=true
    AND COALESCE(sb.on_hand-sb.reserved-sb.damaged-sb.quarantined,0)>0
   ORDER BY p.name,v.sku LIMIT :limit`,
   {replacements:{tenantId:req.tenant!.tenantId,storeId:terminal.storeId,warehouseId:p.data.warehouseId,stockLocationId:p.data.stockLocationId,limit:p.data.limit},type:QueryTypes.SELECT,transaction:tx}));
  const items:any[]=[];let unpricedCount=0;
  for(const row of rows){
   try{
    const quote=await quotePrice(req.tenant!.tenantId,{variantId:row.variantId,quantity:"1",channel:"pos",storeId:terminal.storeId,stateCode:String(context[0].stateCode),supplyInterstate:false});
    items.push({...row,offlineQuote:{quantity:"1",totalMinor:String(quote.total_minor),taxableMinor:String(quote.taxable_minor),
     currencyCode:String(quote.currency_code).trim(),isTaxInclusive:Boolean(quote.is_tax_inclusive),taxCode:quote.tax_code??null}});
   }catch{unpricedCount++;}
  }
  const generatedAt=new Date().toISOString(),expiresAt=new Date(Date.now()+4*60*60*1000).toISOString();
  const body={storeId:terminal.storeId,warehouseId:p.data.warehouseId,stockLocationId:p.data.stockLocationId,
   currencyCode:String(context[0].currencyCode).trim(),generatedAt,expiresAt,items,unpricedCount};
  const snapshotVersion=createHash("sha256").update(JSON.stringify(body)).digest("hex");
  return res.json({data:{...body,snapshotVersion}});
 }catch(e){return next(e);}
});
syncRouter.get("/sync/status", requireTenantPermission("pos.catalogue.read"), async (req,res,next) => {
 try {
  const rows = await withTenantTransaction(req.tenant!.tenantId, tx => sequelize.query<any>(`
   SELECT COALESCE(c.last_received_sequence,0)::text AS "lastReceivedSequence",
          COALESCE(c.last_pull_cursor,0)::text AS "lastPullCursor",
          c.last_seen_at AS "lastSeenAt",
          (SELECT count(*)::int FROM sync.terminal_event_inbox e
            WHERE e.tenant_id=:tenantId AND e.terminal_id=:terminalId
              AND e.processing_status IN ('received','review_required','conflict')) AS "pendingReview"
    FROM (SELECT 1) x LEFT JOIN sync.terminal_cursors c
      ON c.tenant_id=:tenantId AND c.terminal_id=:terminalId`,
   { replacements:{tenantId:req.tenant!.tenantId,terminalId:req.posTerminal!.id},type:QueryTypes.SELECT,transaction:tx }));
  return res.json({data:{terminalId:req.posTerminal!.id,storeId:req.posTerminal!.storeId,...rows[0]}});
 } catch(e){return next(e);}
});

syncRouter.post("/sync/push", requireTenantPermission("pos.terminal.use"), async (req,res,next) => {
 try {
  const parsed=z.object({events:z.array(envelopeSchema).min(1).max(100)}).strict().safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  const events=parsed.data.events;
  const ids=new Set(events.map(e=>e.eventId));
  const seqs=new Set(events.map(e=>e.sequence));
  if(ids.size!==events.length || seqs.size!==events.length)
   return res.status(400).json({error:"DUPLICATE_EVENT_OR_SEQUENCE_IN_BATCH"});
  const results=await withTenantTransaction(req.tenant!.tenantId,async tx=>{
   const terminal=req.posTerminal!;
   const current=await sequelize.query<any>(`
    INSERT INTO sync.terminal_cursors(tenant_id,store_id,terminal_id)
    VALUES(:tenantId,:storeId,:terminalId)
    ON CONFLICT(tenant_id,terminal_id) DO UPDATE SET last_seen_at=now(),updated_at=now()
    RETURNING last_received_sequence AS "lastReceivedSequence"`,
    {replacements:{tenantId:req.tenant!.tenantId,storeId:terminal.storeId,terminalId:terminal.id},type:QueryTypes.SELECT,transaction:tx});
   let maxSequence=Number(current[0].lastReceivedSequence);
   const output=[];
   for(const event of events){
    const canonical=JSON.stringify(event.payload);
    const hash=createHash("sha256").update(canonical).digest("hex");
    const prior=await sequelize.query<any>(`
     SELECT event_id AS "eventId",payload_sha256 AS "payloadHash",processing_status AS status,
            processing_code AS code
       FROM sync.terminal_event_inbox
      WHERE tenant_id=:tenantId AND terminal_id=:terminalId AND event_id=:eventId`,
     {replacements:{tenantId:req.tenant!.tenantId,terminalId:terminal.id,eventId:event.eventId},type:QueryTypes.SELECT,transaction:tx});
    if(prior.length){
     if(prior[0].payloadHash!==hash){
      await sequelize.query(`INSERT INTO sync.terminal_conflicts
       (tenant_id,store_id,terminal_id,event_id,conflict_code,details)
       VALUES(:tenantId,:storeId,:terminalId,:eventId,'EVENT_ID_PAYLOAD_MISMATCH',
        jsonb_build_object('message','A previously received event ID was replayed with different content'))
       ON CONFLICT DO NOTHING`,
       {replacements:{tenantId:req.tenant!.tenantId,storeId:terminal.storeId,terminalId:terminal.id,eventId:event.eventId},transaction:tx});
      output.push({eventId:event.eventId,status:"conflict",code:"EVENT_ID_PAYLOAD_MISMATCH"});
     } else output.push({eventId:event.eventId,status:"duplicate",code:prior[0].code??null});
     continue;
    }
    if(event.sequence<=maxSequence){
     output.push({eventId:event.eventId,status:"rejected",code:"STALE_TERMINAL_SEQUENCE"});
     continue;
    }
    // The inbox deliberately records the event; domain posting is a separate
    // reviewed worker so an offline event can never falsely claim a bill was posted.
    await sequelize.query(`INSERT INTO sync.terminal_event_inbox
      (tenant_id,store_id,terminal_id,event_id,terminal_sequence,event_type,schema_version,
       occurred_at,payload,payload_sha256,processing_status,processing_code)
      VALUES(:tenantId,:storeId,:terminalId,:eventId,:sequence,:eventType,:schemaVersion,
       :occurredAt,CAST(:payload AS jsonb),:hash,'review_required','DOMAIN_HANDLER_NOT_CONFIGURED')`,
     {replacements:{tenantId:req.tenant!.tenantId,storeId:terminal.storeId,terminalId:terminal.id,
       eventId:event.eventId,sequence:event.sequence,eventType:event.eventType,schemaVersion:event.schemaVersion,
       occurredAt:event.occurredAt,payload:JSON.stringify(event.payload),hash},transaction:tx});
    maxSequence=Math.max(maxSequence,event.sequence);
    output.push({eventId:event.eventId,status:"accepted_for_review",code:"DOMAIN_HANDLER_NOT_CONFIGURED"});
   }
   await sequelize.query(`UPDATE sync.terminal_cursors SET last_received_sequence=:sequence,
      last_seen_at=now(),updated_at=now()
      WHERE tenant_id=:tenantId AND terminal_id=:terminalId`,
    {replacements:{tenantId:req.tenant!.tenantId,terminalId:terminal.id,sequence:maxSequence},transaction:tx});
   return output;
  });
  return res.status(202).json({data:{results}});
 }catch(e){return next(e);}
});

syncRouter.get("/sync/pull", requireTenantPermission("pos.catalogue.read"), async (req,res,next)=>{
 try{
  const p=z.object({cursor:z.coerce.number().int().nonnegative().default(0),limit:z.coerce.number().int().min(1).max(500).default(200)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  // P19 establishes a versioned cursor contract. Dataset delta producers are
  // intentionally reported empty until catalogue/pricing/inventory emit sync versions.
  const nextCursor=p.data.cursor;
  return res.json({data:{cursor:p.data.cursor,nextCursor,hasMore:false,changes:[],datasets:{catalogue:"not_published",pricing:"not_published",tax:"not_published",inventory:"not_published"}}});
 }catch(e){return next(e);}
});

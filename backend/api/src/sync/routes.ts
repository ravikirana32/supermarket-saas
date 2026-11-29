import { Router } from "express";
import { createHash } from "node:crypto";
import { z } from "zod";
import { QueryTypes } from "sequelize";
import { requireAuth,requireRecentMfa } from "../auth/middleware.js";
import { resolveTenantContext, withTenantTransaction } from "../tenancy/context.js";
import { resolvePosTerminal } from "../pos/middleware.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { sequelize } from "../db/index.js";
import { quotePrice } from "../pricing/service.js";
import { quoteCheckout,createCheckout } from "../billing/service.js";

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

const offlineCashPayloadSchema=z.object({
 storeId:z.string().uuid(),warehouseId:z.string().uuid(),stockLocationId:z.string().uuid(),
 snapshotVersion:z.string().regex(/^[a-f0-9]{64}$/),snapshotGeneratedAt:z.string().datetime({offset:true}),
 snapshotExpiresAt:z.string().datetime({offset:true}),currencyCode:z.string().length(3),
 cashShiftId:z.string().uuid(),
 lines:z.array(z.object({variantId:z.string().uuid(),quantity:z.string().regex(/^[1-9][0-9]{0,5}$/),
  snapshotUnitTotalMinor:z.string().regex(/^(0|[1-9][0-9]{0,13})$/),
  snapshotLineTotalMinor:z.string().regex(/^(0|[1-9][0-9]{0,13})$/)}).strict()).min(1).max(100),
 snapshotTotalMinor:z.string().regex(/^[1-9][0-9]{0,13}$/),
 cashTenderMinor:z.string().regex(/^[1-9][0-9]{0,13}$/),
 customerReference:z.string().max(320).nullable().optional()
}).strict();

async function markOfflineSaleConflict(tenantId:string,terminal:any,event:any,code:string,details:Record<string,unknown>){
 await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query(`UPDATE sync.terminal_event_inbox SET processing_status='conflict',
   processing_code=:code,processed_at=now(),processing_attempts=processing_attempts+1,result_payload=CAST(:details AS jsonb)
   WHERE tenant_id=:tenantId AND terminal_id=:terminalId AND event_id=:eventId
    AND processing_status<>'applied'`,
   {replacements:{tenantId,terminalId:terminal.id,eventId:event.event_id,code,details:JSON.stringify(details)},transaction:tx});
  await sequelize.query(`INSERT INTO sync.terminal_conflicts
   (tenant_id,store_id,terminal_id,event_id,conflict_code,details)
   VALUES(:tenantId,:storeId,:terminalId,:eventId,:code,CAST(:details AS jsonb))
   ON CONFLICT(tenant_id,terminal_id,event_id,conflict_code) DO NOTHING`,
   {replacements:{tenantId,storeId:terminal.storeId,terminalId:terminal.id,eventId:event.event_id,code,details:JSON.stringify(details)},transaction:tx});
 });
}

syncRouter.get("/sync/offline-sales/pending",async(req,res,next)=>{
 try{
  const p=z.object({limit:z.coerce.number().int().min(1).max(50).default(20)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query<any>(`
   SELECT event_id AS "eventId",terminal_sequence AS sequence,occurred_at AS "occurredAt",payload
   FROM sync.terminal_event_inbox
   WHERE tenant_id=:tenantId AND terminal_id=:terminalId AND event_type='pos.offline_cash_sale'
    AND processing_status IN ('received','review_required')
   ORDER BY terminal_sequence LIMIT :limit`,
   {replacements:{tenantId:req.tenant!.tenantId,terminalId:req.posTerminal!.id,limit:p.data.limit},type:QueryTypes.SELECT,transaction:tx}));
  return res.json({data:rows});
 }catch(e){return next(e);}
});

syncRouter.post("/sync/offline-sales/reconcile",async(req,res,next)=>{
 try{
  const p=z.object({eventId:z.string().uuid()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const terminal=req.posTerminal!,tenantId=req.tenant!.tenantId;
  const eventRows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
   SELECT event_id,terminal_sequence,event_type,occurred_at,payload,processing_status,processing_code,
    result_reference_id,result_payload
   FROM sync.terminal_event_inbox
   WHERE tenant_id=:tenantId AND terminal_id=:terminalId AND event_id=:eventId FOR UPDATE`,
   {replacements:{tenantId,terminalId:terminal.id,eventId:p.data.eventId},type:QueryTypes.SELECT,transaction:tx}));
  if(!eventRows.length)return res.status(404).json({error:"OFFLINE_SALE_EVENT_NOT_FOUND"});
  const event=eventRows[0];
  if(event.event_type!=="pos.offline_cash_sale")return res.status(400).json({error:"UNSUPPORTED_OFFLINE_EVENT_TYPE"});
  if(event.processing_status==="applied")return res.json({data:{status:"applied",duplicate:true,billId:event.result_reference_id,result:event.result_payload}});
  if(event.processing_status==="conflict")return res.status(409).json({data:{status:"conflict",code:event.processing_code,details:event.result_payload}});
  if(!["received","review_required"].includes(event.processing_status))return res.status(409).json({error:"OFFLINE_SALE_EVENT_NOT_RECONCILABLE",status:event.processing_status});

  const parsed=offlineCashPayloadSchema.safeParse(event.payload);
  if(!parsed.success){
   await markOfflineSaleConflict(tenantId,terminal,event,"OFFLINE_SALE_PAYLOAD_INVALID",{issues:parsed.error.issues.map(x=>({path:x.path,code:x.code}))});
   return res.status(409).json({data:{status:"conflict",code:"OFFLINE_SALE_PAYLOAD_INVALID"}});
  }
  const payload=parsed.data;
  const occurredAt=new Date(event.occurred_at).getTime(),generatedAt=Date.parse(payload.snapshotGeneratedAt),expiresAt=Date.parse(payload.snapshotExpiresAt);
  if(payload.storeId!==terminal.storeId||!Number.isFinite(occurredAt)||occurredAt<generatedAt||occurredAt>expiresAt){
   await markOfflineSaleConflict(tenantId,terminal,event,"OFFLINE_SALE_SNAPSHOT_OR_STORE_INVALID",{storeMatches:payload.storeId===terminal.storeId,occurredAt:event.occurred_at,snapshotGeneratedAt:payload.snapshotGeneratedAt,snapshotExpiresAt:payload.snapshotExpiresAt});
   return res.status(409).json({data:{status:"conflict",code:"OFFLINE_SALE_SNAPSHOT_OR_STORE_INVALID"}});
  }
  let computed=0n;
  for(const line of payload.lines){
   const unit=BigInt(line.snapshotUnitTotalMinor),quantity=BigInt(line.quantity),lineTotal=BigInt(line.snapshotLineTotalMinor);
   if(unit*quantity!==lineTotal){
    await markOfflineSaleConflict(tenantId,terminal,event,"OFFLINE_SALE_LINE_TOTAL_MISMATCH",{variantId:line.variantId});
    return res.status(409).json({data:{status:"conflict",code:"OFFLINE_SALE_LINE_TOTAL_MISMATCH"}});
   }
   computed+=lineTotal;
  }
  if(computed!==BigInt(payload.snapshotTotalMinor)||payload.cashTenderMinor!==payload.snapshotTotalMinor){
   await markOfflineSaleConflict(tenantId,terminal,event,"OFFLINE_SALE_TOTAL_OR_CASH_MISMATCH",{computedMinor:computed.toString(),snapshotTotalMinor:payload.snapshotTotalMinor,cashTenderMinor:payload.cashTenderMinor});
   return res.status(409).json({data:{status:"conflict",code:"OFFLINE_SALE_TOTAL_OR_CASH_MISMATCH"}});
  }
  const shifts=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
   SELECT id FROM cash.shifts WHERE tenant_id=:tenantId AND id=:cashShiftId AND store_id=:storeId
    AND terminal_id=:terminalId AND cashier_user_id=:userId AND status='open'
    AND opened_at<=:occurredAt LIMIT 1`,
   {replacements:{tenantId,cashShiftId:payload.cashShiftId,storeId:terminal.storeId,terminalId:terminal.id,userId:req.auth!.userId,occurredAt:event.occurred_at},type:QueryTypes.SELECT,transaction:tx}));
  if(!shifts.length){
   await markOfflineSaleConflict(tenantId,terminal,event,"OFFLINE_SALE_CASH_SHIFT_NOT_ACTIVE",{cashShiftId:payload.cashShiftId});
   return res.status(409).json({data:{status:"conflict",code:"OFFLINE_SALE_CASH_SHIFT_NOT_ACTIVE"}});
  }
  const lines=payload.lines.map(line=>({variantId:line.variantId,quantity:line.quantity}));
  let quote:any;
  try{quote=await quoteCheckout(tenantId,{storeId:terminal.storeId,lines,customerReference:payload.customerReference??null});}
  catch(error:any){
   await markOfflineSaleConflict(tenantId,terminal,event,"OFFLINE_SALE_REQUOTE_FAILED",{reason:String(error?.message??"REQUOTE_FAILED").slice(0,120)});
   return res.status(409).json({data:{status:"conflict",code:"OFFLINE_SALE_REQUOTE_FAILED"}});
  }
  if(String(quote.totalMinor)!==payload.snapshotTotalMinor||String(quote.currencyCode).trim().toUpperCase()!==payload.currencyCode.toUpperCase()){
   await markOfflineSaleConflict(tenantId,terminal,event,"OFFLINE_SALE_PRICE_OR_TAX_CHANGED",{snapshotTotalMinor:payload.snapshotTotalMinor,currentTotalMinor:String(quote.totalMinor),snapshotCurrency:payload.currencyCode,currentCurrency:quote.currencyCode});
   return res.status(409).json({data:{status:"conflict",code:"OFFLINE_SALE_PRICE_OR_TAX_CHANGED",currentTotalMinor:String(quote.totalMinor),currencyCode:quote.currencyCode}});
  }
  let checkout:any;
  try{
   checkout=await createCheckout(tenantId,req.auth!.userId,{
    storeId:terminal.storeId,warehouseId:payload.warehouseId,stockLocationId:payload.stockLocationId,
    terminalId:terminal.id,idempotencyKey:`offline:${terminal.id}:${event.event_id}`,
    customerReference:payload.customerReference??null,lines,
    expectedTotalMinor:payload.snapshotTotalMinor,expectedCurrencyCode:payload.currencyCode,
    tenders:[{method:"cash",amountMinor:payload.cashTenderMinor,idempotencyKey:`offline:${event.event_id}:cash`}]
   });
  }catch(error:any){
   await markOfflineSaleConflict(tenantId,terminal,event,"OFFLINE_SALE_POSTING_FAILED",{reason:String(error?.message??"POSTING_FAILED").slice(0,120)});
   return res.status(409).json({data:{status:"conflict",code:"OFFLINE_SALE_POSTING_FAILED"}});
  }
  const bill=checkout.bill;
  await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE sync.terminal_event_inbox
   SET processing_status='applied',processing_code='OFFLINE_CASH_SALE_POSTED',processed_at=now(),
    result_reference_id=:billId,result_payload=CAST(:result AS jsonb),processing_attempts=processing_attempts+1
   WHERE tenant_id=:tenantId AND terminal_id=:terminalId AND event_id=:eventId
    AND processing_status IN ('received','review_required','conflict')`,
   {replacements:{tenantId,terminalId:terminal.id,eventId:event.event_id,billId:bill.id,
    result:JSON.stringify({billId:bill.id,billNumber:bill.bill_number,status:bill.status,totalMinor:bill.total_minor})},type:QueryTypes.UPDATE,transaction:tx}));
  await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE sync.terminal_conflicts SET resolution_status='resolved',resolved_at=now()
   WHERE tenant_id=:tenantId AND terminal_id=:terminalId AND event_id=:eventId AND resolution_status='open'`,
   {replacements:{tenantId,terminalId:terminal.id,eventId:event.event_id},type:QueryTypes.UPDATE,transaction:tx}));
  return res.json({data:{status:"applied",duplicate:Boolean(checkout.replayed),bill}});
 }catch(e){return next(e);}
});

syncRouter.get("/sync/offline-sales/conflicts",async(req,res,next)=>{
 try{
  const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query<any>(`
   SELECT c.id AS "conflictId",c.event_id AS "eventId",c.conflict_code AS code,c.details,
    c.created_at AS "createdAt",e.processing_code AS "processingCode",e.result_payload AS "processingDetails"
   FROM sync.terminal_conflicts c JOIN sync.terminal_event_inbox e
    ON e.tenant_id=c.tenant_id AND e.terminal_id=c.terminal_id AND e.event_id=c.event_id
   WHERE c.tenant_id=:tenantId AND c.terminal_id=:terminalId AND c.resolution_status='open'
    AND e.event_type='pos.offline_cash_sale'
   ORDER BY c.created_at DESC LIMIT 50`,
   {replacements:{tenantId:req.tenant!.tenantId,terminalId:req.posTerminal!.id},type:QueryTypes.SELECT,transaction:tx}));
  return res.json({data:rows});
 }catch(e){return next(e);}
});
syncRouter.post("/sync/offline-sales/conflicts/:conflictId/dismiss",requireTenantPermission("pos.terminal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{
  const p=z.object({reason:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query<any>(`
   UPDATE sync.terminal_conflicts SET resolution_status='dismissed',resolved_at=now(),
    resolved_by=:userId,resolution_note=:reason
   WHERE tenant_id=:tenantId AND terminal_id=:terminalId AND id=:id AND resolution_status='open'
   RETURNING id,event_id,resolution_status,resolved_at,resolution_note`,
   {replacements:{tenantId:req.tenant!.tenantId,terminalId:req.posTerminal!.id,id:req.params.conflictId,userId:req.auth!.userId,reason:p.data.reason},type:QueryTypes.SELECT,transaction:tx}));
  if(!rows.length)return res.status(404).json({error:"OFFLINE_CONFLICT_NOT_FOUND_OR_ALREADY_CLOSED"});
  await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query(`
   UPDATE sync.terminal_event_inbox e SET processing_status='rejected',
    processing_code='OFFLINE_SALE_CONFLICT_DISMISSED',processed_at=now(),
    result_payload=jsonb_build_object('resolutionNote',:reason,'resolvedBy',:userId)
   WHERE e.tenant_id=:tenantId AND e.terminal_id=:terminalId AND e.event_id=:eventId
    AND e.processing_status='conflict'
    AND NOT EXISTS(SELECT 1 FROM sync.terminal_conflicts c WHERE c.tenant_id=e.tenant_id
      AND c.terminal_id=e.terminal_id AND c.event_id=e.event_id AND c.resolution_status='open')`,
   {replacements:{tenantId:req.tenant!.tenantId,terminalId:req.posTerminal!.id,eventId:rows[0].event_id,reason:p.data.reason,userId:req.auth!.userId},type:QueryTypes.UPDATE,transaction:tx}));
  return res.json({data:rows[0]});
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

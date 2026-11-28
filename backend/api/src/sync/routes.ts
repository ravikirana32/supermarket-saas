import { Router } from "express";
import { createHash } from "node:crypto";
import { z } from "zod";
import { QueryTypes } from "sequelize";
import { requireAuth } from "../auth/middleware.js";
import { resolveTenantContext, withTenantTransaction } from "../tenancy/context.js";
import { resolvePosTerminal } from "../pos/middleware.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { sequelize } from "../db/index.js";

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

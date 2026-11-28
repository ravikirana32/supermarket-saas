import { QueryTypes } from "sequelize";
import { createProviderOperationExecutor } from "../src/platform/provider-operation-governance-p214.mjs";
import { sequelize } from "../src/db/index.js";
import { withTenantTransaction } from "../src/tenancy/context.js";
import { dispatchProviderRefund, parseRefundProviderAdapterConfig, summarizeRefundProviderAdapterConfig } from "../src/billing/refund-provider-adapter.js";
import { lateCaptureRefundIdempotencyKey, lateCaptureDispatchState } from "../src/billing/late-capture-refund-dispatch-contract.js";

const adapters = parseRefundProviderAdapterConfig(process.env.REFUND_PROVIDER_ADAPTERS_JSON);
const summary = summarizeRefundProviderAdapterConfig(adapters);
console.info(JSON.stringify({ event: "late_capture_refund_adapters_loaded", ...summary }));
const pollMs = Math.min(Math.max(Number(process.env.LATE_CAPTURE_REFUND_POLL_MS ?? 15000), 3000), 300000);
const batchSize = Math.min(Math.max(Number(process.env.LATE_CAPTURE_REFUND_BATCH_SIZE ?? 10), 1), 30);
let running = true;
process.on("SIGINT", () => { running = false; });
process.on("SIGTERM", () => { running = false; });

async function claim(tenantId: string) {
 return withTenantTransaction(tenantId, async tx => {
  await sequelize.query(`INSERT INTO billing.late_capture_refund_dispatches
   (tenant_id,obligation_id,provider_code,idempotency_key)
   SELECT o.tenant_id,o.id,o.provider_code,'late-capture-refund:'||o.id::text
   FROM billing.payment_capture_recovery_obligations o
   WHERE o.tenant_id=:tenantId AND o.status='refund_due'
   ON CONFLICT(tenant_id,obligation_id) DO NOTHING`, {replacements:{tenantId},transaction:tx});
  const expired = await sequelize.query<any>(`UPDATE billing.late_capture_refund_dispatches
   SET status='outcome_unknown',lease_until=NULL,last_error_code='WORKER_LEASE_EXPIRED_PROVIDER_OUTCOME_UNKNOWN',updated_at=now()
   WHERE tenant_id=:tenantId AND status='dispatching' AND lease_until<=now() RETURNING id`,
   {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  for (const e of expired) await sequelize.query(`INSERT INTO billing.late_capture_refund_dispatch_events
   (tenant_id,dispatch_id,event_type,detail) VALUES(:tenantId,:id,'outcome_unknown','Worker lease expired; do not resend until provider status is reconciled')`,
   {replacements:{tenantId,id:e.id},transaction:tx});
  const rows = await sequelize.query<any>(`SELECT d.id,d.obligation_id,d.provider_code,d.idempotency_key,d.dispatch_attempts,
    o.provider_reference,o.amount_minor::text,o.currency_code
   FROM billing.late_capture_refund_dispatches d
   JOIN billing.payment_capture_recovery_obligations o ON o.id=d.obligation_id AND o.tenant_id=d.tenant_id
   WHERE d.tenant_id=:tenantId AND d.status='pending' AND d.dispatch_attempts=0
    AND o.status='refund_due' AND d.dispatch_attempts<10 AND d.provider_code IN (:providerCodes)
   ORDER BY d.created_at,d.id FOR UPDATE OF d SKIP LOCKED LIMIT :batchSize`,
   {replacements:{tenantId,batchSize,providerCodes:Object.keys(adapters).filter(code=>adapters[code]?.capabilityProfile?.supportsDispatch??true)},type:QueryTypes.SELECT,transaction:tx});
  const claimed=[];
  for (const row of rows) {
   await sequelize.query(`UPDATE billing.late_capture_refund_dispatches SET status='dispatching',dispatch_attempts=dispatch_attempts+1,
    lease_until=now()+interval '2 minutes',updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='pending'`,
    {replacements:{tenantId,id:row.id},transaction:tx});
   await sequelize.query(`INSERT INTO billing.late_capture_refund_dispatch_events(tenant_id,dispatch_id,event_type,detail)
    VALUES(:tenantId,:id,'dispatch_started','Provider refund request started')`,{replacements:{tenantId,id:row.id},transaction:tx});
   claimed.push(row);
  }
  return claimed;
 });
}

async function finish(tenantId:string,row:any,result:{outcome:"accepted"|"rejected"|"unknown";reference?:string|null;httpStatus?:number;error?:string}) {
 await withTenantTransaction(tenantId,async tx=>{
  const current=await sequelize.query<any>(`SELECT status,provider_reference FROM billing.late_capture_refund_dispatches
   WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,{replacements:{tenantId,id:row.id},type:QueryTypes.SELECT,transaction:tx});
  if(!current.length)return;
  let state=lateCaptureDispatchState(result.outcome);
  let eventType=state;
  if(current[0].status!=='dispatching') { eventType='dispatch_result_superseded'; }
  else if(current[0].provider_reference && result.reference && current[0].provider_reference!==result.reference) {
   state='outcome_unknown';eventType='provider_reference_conflict';
  }
  if(current[0].status==='dispatching') await sequelize.query(`UPDATE billing.late_capture_refund_dispatches
   SET status=:status,provider_reference=COALESCE(provider_reference,:reference),lease_until=NULL,
    last_error_code=:error,dispatched_at=CASE WHEN :status='submitted' THEN now() ELSE dispatched_at END,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id AND status='dispatching'`,
   {replacements:{tenantId,id:row.id,status:state,reference:result.reference??null,error:result.error??null},transaction:tx});
  await sequelize.query(`INSERT INTO billing.late_capture_refund_dispatch_events
   (tenant_id,dispatch_id,event_type,http_status,provider_reference,detail)
   VALUES(:tenantId,:id,:event,:httpStatus,:reference,:detail)`,
   {replacements:{tenantId,id:row.id,event:eventType,httpStatus:result.httpStatus??null,reference:result.reference??null,
    detail:(result.error??(state==='submitted'?'Provider accepted request; signed confirmation is still required':null))?.slice(0,500)??null},transaction:tx});
 });
}

async function processTenant(tenantId:string) {
 const providerCodes=Object.keys(adapters).filter(code=>adapters[code]?.capabilityProfile?.supportsDispatch??true);
 if(!providerCodes.length)return;
 const rows=await claim(tenantId);
 for(const row of rows) {
  const config=adapters[row.provider_code];
  if(!config || !(config.capabilityProfile?.supportsDispatch ?? true)) continue;
  try {
   const execute=createProviderOperationExecutor({tenantId,providerCode:row.provider_code,actorId:'system:late-capture-refund-dispatch-worker',endpoint:config.endpoint!});
   const result=await dispatchProviderRefund(config,{refundIntentId:row.obligation_id,providerCode:row.provider_code,
    amountMinor:row.amount_minor,currencyCode:String(row.currency_code).trim().toUpperCase(),
    originalProviderReference:row.provider_reference,idempotencyKey:row.idempotency_key},execute);
   await finish(tenantId,row,{outcome:result.outcome,reference:result.providerReference,httpStatus:result.statusCode});
  } catch(error) {
   await finish(tenantId,row,{outcome:'unknown',error:error instanceof Error?error.name:'PROVIDER_REQUEST_ERROR'});
  }
 }
}

while(running) {
 try {
  const tenants=await sequelize.query<any>(`SELECT DISTINCT tenant_id FROM billing.payment_capture_recovery_obligations
   WHERE status='refund_due' ORDER BY tenant_id`,{type:QueryTypes.SELECT});
  for(const row of tenants) { if(!running)break; await processTenant(row.tenant_id); }
 } catch(error) { console.error(JSON.stringify({event:'late_capture_refund_worker_error',name:error instanceof Error?error.name:'unknown'})); }
 if(running) await new Promise(resolve=>setTimeout(resolve,pollMs));
}
await sequelize.close();

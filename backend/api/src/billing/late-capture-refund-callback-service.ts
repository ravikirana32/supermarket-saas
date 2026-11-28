import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { createJournalInTransaction } from "../finance/service.js";
import { lateCaptureRefundNotificationKey, lateCaptureRefundCustomerGuidance } from "./late-capture-refund-notification-contract.js";

const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
type CallbackInput={obligationId:string;providerCode:string;providerEventId:string;providerReference:string;amountMinor:string;currencyCode:string;payloadHash:string;failureReason?:string};

export async function applyLateCaptureRefundCallback(tenantId:string,input:CallbackInput,outcome:"confirmed"|"failed"){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT d.id AS dispatch_id,d.status AS dispatch_status,d.provider_code,d.provider_reference,d.dispatch_attempts,
    o.id AS obligation_id,o.status AS obligation_status,o.amount_minor::text,o.currency_code,o.bill_id,o.provider_reference AS capture_reference
   FROM billing.late_capture_refund_dispatches d JOIN billing.payment_capture_recovery_obligations o
    ON o.id=d.obligation_id AND o.tenant_id=d.tenant_id
   WHERE d.tenant_id=:tenantId AND o.id=:obligationId FOR UPDATE OF d,o`,
   {replacements:{tenantId,obligationId:input.obligationId},type:QueryTypes.SELECT,transaction:tx});
  const r=rows[0];if(!r)fail("LATE_CAPTURE_REFUND_NOT_FOUND",404);
  if(r.provider_code!==input.providerCode)fail("LATE_CAPTURE_REFUND_PROVIDER_MISMATCH");
  if(r.amount_minor!==input.amountMinor||String(r.currency_code).trim().toUpperCase()!==input.currencyCode.toUpperCase())fail("LATE_CAPTURE_REFUND_AMOUNT_OR_CURRENCY_MISMATCH");
  if(r.provider_reference && r.provider_reference!==input.providerReference)fail("LATE_CAPTURE_REFUND_PROVIDER_REFERENCE_CONFLICT");
  if(!["submitted","outcome_unknown","confirmed","failed","rejected"].includes(r.dispatch_status))fail("LATE_CAPTURE_REFUND_NOT_DISPATCHED");
  const prior=await sequelize.query<any>(`SELECT dispatch_id,event_type,payload_hash,provider_reference FROM billing.late_capture_refund_callback_events
   WHERE tenant_id=:tenantId AND provider_code=:provider AND provider_event_id=:event FOR UPDATE`,
   {replacements:{tenantId,provider:input.providerCode,event:input.providerEventId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){const e=prior[0];if(e.dispatch_id!==r.dispatch_id||e.event_type!==outcome||e.payload_hash!==input.payloadHash||e.provider_reference!==input.providerReference)fail("LATE_CAPTURE_REFUND_PROVIDER_EVENT_ID_REUSED",409);
   return {obligationId:r.obligation_id,status:r.obligation_status,replayed:true};}
  if(["confirmed","failed"].includes(r.dispatch_status))fail("LATE_CAPTURE_REFUND_CONTRADICTORY_OUTCOME",409);
  await sequelize.query(`INSERT INTO billing.late_capture_refund_callback_events
   (tenant_id,dispatch_id,provider_code,provider_event_id,provider_reference,event_type,amount_minor,currency_code,payload_hash,failure_reason)
   VALUES(:tenantId,:dispatch,:provider,:event,:reference,:outcome,:amount,:currency,:hash,:reason)`,
   {replacements:{tenantId,dispatch:r.dispatch_id,provider:input.providerCode,event:input.providerEventId,reference:input.providerReference,
    outcome,amount:input.amountMinor,currency:input.currencyCode.toUpperCase(),hash:input.payloadHash,reason:input.failureReason?.slice(0,500)??null},transaction:tx});
  const journalDate=new Date().toISOString().slice(0,10);
  const liability=await sequelize.query<any>(`SELECT id FROM finance.journal_entries WHERE tenant_id=:tenantId AND source_type='late_capture_refund_liability' AND source_id=:sourceId`,
   {replacements:{tenantId,sourceId:r.obligation_id},type:QueryTypes.SELECT,transaction:tx});
  if(!liability.length) await createJournalInTransaction(tx,tenantId,null,{entryDate:journalDate,description:"Recognize late-capture customer refund liability",reference:r.capture_reference,
   sourceType:"late_capture_refund_liability",sourceId:r.obligation_id,currencyCode:input.currencyCode.toUpperCase(),post:true,
   lines:[{accountCode:"1020",description:"Captured funds held in processor clearing",debitMinor:input.amountMinor,creditMinor:"0"},
    {accountCode:"2300",description:"Customer refund payable",debitMinor:"0",creditMinor:input.amountMinor}]});
  if(outcome==="confirmed"){
   const existing=await sequelize.query<any>(`SELECT id FROM finance.journal_entries WHERE tenant_id=:tenantId AND source_type='late_capture_refund_settlement' AND source_id=:sourceId`,
    {replacements:{tenantId,sourceId:r.obligation_id},type:QueryTypes.SELECT,transaction:tx});
   if(!existing.length) await createJournalInTransaction(tx,tenantId,null,{entryDate:journalDate,description:"Settlement of late-capture customer refund liability",reference:input.providerReference,
    sourceType:"late_capture_refund_settlement",sourceId:r.obligation_id,currencyCode:input.currencyCode.toUpperCase(),post:true,
    lines:[{accountCode:"2300",description:"Clear customer refunds payable",debitMinor:input.amountMinor,creditMinor:"0"},
     {accountCode:"1020",description:"Provider refund settlement",debitMinor:"0",creditMinor:input.amountMinor}]});
  }
  await sequelize.query(`UPDATE billing.payment_capture_recovery_obligations SET status=:status WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:r.obligation_id,status:outcome==="confirmed"?"refund_confirmed":"refund_failed"},transaction:tx});
  await sequelize.query(`UPDATE billing.late_capture_refund_dispatches SET status=:status,provider_reference=:reference,confirmed_at=CASE WHEN :outcome='confirmed' THEN now() ELSE confirmed_at END,
    lease_until=NULL,last_error_code=:reason,updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:r.dispatch_id,status:outcome,reference:input.providerReference,outcome,reason:input.failureReason?.slice(0,120)??null},transaction:tx});
  await sequelize.query(`INSERT INTO billing.late_capture_refund_dispatch_events(tenant_id,dispatch_id,event_type,provider_reference,detail)
   VALUES(:tenantId,:id,:event,:reference,:detail)`,{replacements:{tenantId,id:r.dispatch_id,event:`callback_${outcome}`,reference:input.providerReference,detail:input.failureReason?.slice(0,500)??"Signed provider callback accepted"},transaction:tx});
  await sequelize.query(`INSERT INTO identity.notification_outbox(tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
   SELECT b.tenant_id,u.id,CASE WHEN NULLIF(btrim(u.email),'') IS NOT NULL THEN 'email' ELSE 'sms' END,
    'commerce.pos_refund.status',COALESCE(NULLIF(btrim(u.email),''),NULLIF(btrim(u.phone),'')),
    jsonb_build_object('refundId',o.id,'status',:status,'attemptNumber',:attempt,'amountMinor',o.amount_minor::text,'currencyCode',o.currency_code,'billNumber',b.bill_number,'guidance',:guidance,'updatedAt',now()),
    :notificationKey
   FROM billing.payment_capture_recovery_obligations o JOIN billing.bills b ON b.id=o.bill_id AND b.tenant_id=o.tenant_id
   JOIN commerce.customers c ON c.tenant_id=b.tenant_id AND c.id=CASE WHEN b.customer_reference ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN b.customer_reference::uuid ELSE NULL END AND c.status='active'
   JOIN identity.users u ON u.id=c.user_id AND u.status='active'
   WHERE o.tenant_id=:tenantId AND o.id=:id AND (NULLIF(btrim(u.email),'') IS NOT NULL OR NULLIF(btrim(u.phone),'') IS NOT NULL)
   ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING`,
   {replacements:{tenantId,id:r.obligation_id,status:outcome,attempt:Number(r.dispatch_attempts)||1,
    guidance:lateCaptureRefundCustomerGuidance(outcome),notificationKey:lateCaptureRefundNotificationKey(r.obligation_id,outcome,Math.max(1,Number(r.dispatch_attempts)||1))},transaction:tx});
  return {obligationId:r.obligation_id,status:outcome==="confirmed"?"refund_confirmed":"refund_failed",replayed:false,journalPosted:outcome==="confirmed"};
 });
}

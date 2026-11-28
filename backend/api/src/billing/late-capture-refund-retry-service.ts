import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { lateCaptureRefundNotificationKey, lateCaptureRefundCustomerGuidance } from "./late-capture-refund-notification-contract.js";

const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
type RetryInput={idempotencyKey:string;reason:string};
export async function retryLateCaptureRefund(tenantId:string,actorUserId:string,obligationId:string,input:RetryInput){
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query(`SELECT pg_advisory_xact_lock(hashtextextended(:lockKey,0))`,{replacements:{lockKey:`late-capture-refund-retry:${tenantId}:${input.idempotencyKey}`},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT id,dispatch_id,obligation_id,retry_number FROM billing.late_capture_refund_retry_requests
   WHERE tenant_id=:tenantId AND idempotency_key=:key`,{replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].obligation_id!==obligationId)fail("LATE_CAPTURE_REFUND_RETRY_IDEMPOTENCY_KEY_REUSED");return {...prior[0],replayed:true};}
  const rows=await sequelize.query<any>(`SELECT d.id AS dispatch_id,d.status AS dispatch_status,d.dispatch_attempts,d.provider_reference,
    o.status AS obligation_status,o.id AS obligation_id
   FROM billing.late_capture_refund_dispatches d JOIN billing.payment_capture_recovery_obligations o
    ON o.id=d.obligation_id AND o.tenant_id=d.tenant_id
   WHERE d.tenant_id=:tenantId AND o.id=:obligationId FOR UPDATE OF d,o`,
   {replacements:{tenantId,obligationId},type:QueryTypes.SELECT,transaction:tx});
  const row=rows[0];if(!row)fail("LATE_CAPTURE_REFUND_NOT_FOUND",404);
  if(!["failed","rejected"].includes(row.dispatch_status))fail("LATE_CAPTURE_REFUND_RETRY_REQUIRES_DEFINITE_FAILURE");
  if(row.dispatch_status==="failed"&&row.obligation_status!=="refund_failed")fail("LATE_CAPTURE_REFUND_OBLIGATION_STATE_CONFLICT");
  if(row.dispatch_attempts>=10)fail("LATE_CAPTURE_REFUND_RETRY_LIMIT_REACHED");
  const retryNumber=Number(row.dispatch_attempts)+1;
  const key=`late-capture-refund-retry:${obligationId}:${input.idempotencyKey}`;
  await sequelize.query(`INSERT INTO billing.late_capture_refund_retry_requests
   (tenant_id,dispatch_id,obligation_id,actor_user_id,idempotency_key,retry_number,reason,previous_provider_reference)
   VALUES(:tenantId,:dispatch,:obligation,:actor,:requestKey,:retryNumber,:reason,:reference)`,
   {replacements:{tenantId,dispatch:row.dispatch_id,obligation:obligationId,actor:actorUserId,requestKey:input.idempotencyKey,retryNumber,reason:input.reason.trim(),reference:row.provider_reference},transaction:tx});
  await sequelize.query(`UPDATE billing.payment_capture_recovery_obligations SET status='refund_due'
   WHERE tenant_id=:tenantId AND id=:id AND status IN ('refund_failed','refund_due')`,
   {replacements:{tenantId,id:obligationId},transaction:tx});
  await sequelize.query(`UPDATE billing.late_capture_refund_dispatches SET status='pending',idempotency_key=:key,provider_reference=NULL,
   lease_until=NULL,last_error_code=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:row.dispatch_id,key},transaction:tx});
  await sequelize.query(`INSERT INTO billing.late_capture_refund_dispatch_events
   (tenant_id,dispatch_id,event_type,detail) VALUES(:tenantId,:id,'operator_retry_authorized',:detail)`,
   {replacements:{tenantId,id:row.dispatch_id,detail:`Retry ${retryNumber} authorized by ${actorUserId}; ${input.reason.trim()}`.slice(0,500)},transaction:tx});
  await sequelize.query(`INSERT INTO identity.notification_outbox
   (tenant_id,user_id,channel,template_code,destination,payload,idempotency_key)
   SELECT b.tenant_id,u.id,CASE WHEN NULLIF(btrim(u.email),'') IS NOT NULL THEN 'email' ELSE 'sms' END,
    'commerce.pos_refund.status',COALESCE(NULLIF(btrim(u.email),''),NULLIF(btrim(u.phone),'')),
    jsonb_build_object('refundId',o.id,'status','retry_queued','attemptNumber',:attempt,
      'amountMinor',o.amount_minor::text,'currencyCode',o.currency_code,'billNumber',b.bill_number,
      'guidance',:guidance,'updatedAt',now()),:notificationKey
   FROM billing.payment_capture_recovery_obligations o
   JOIN billing.bills b ON b.id=o.bill_id AND b.tenant_id=o.tenant_id
   JOIN commerce.customers c ON c.tenant_id=b.tenant_id AND c.id=CASE WHEN b.customer_reference ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN b.customer_reference::uuid ELSE NULL END AND c.status='active'
   JOIN identity.users u ON u.id=c.user_id AND u.status='active'
   WHERE o.tenant_id=:tenantId AND o.id=:id
    AND (NULLIF(btrim(u.email),'') IS NOT NULL OR NULLIF(btrim(u.phone),'') IS NOT NULL)
   ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING`,
   {replacements:{tenantId,id:obligationId,attempt:retryNumber,
    guidance:lateCaptureRefundCustomerGuidance("retry_queued"),
    notificationKey:lateCaptureRefundNotificationKey(obligationId,"retry_queued",retryNumber)},transaction:tx});
  return {obligationId,dispatchId:row.dispatch_id,retryNumber,status:"pending",replayed:false};
 });
}

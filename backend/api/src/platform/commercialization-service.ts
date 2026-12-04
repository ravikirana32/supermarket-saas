import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { calculatePlatformInvoiceTaxInTransaction, postPlatformInvoiceLedgerInTransaction, postPlatformPaymentLedgerInTransaction, postPlatformCreditNoteLedgerInTransaction, postPlatformRefundSettlementLedgerInTransaction } from "./finance-ledger-service.js";
import { enqueueSubscriptionBillingNoticeInTransaction } from "./subscription-billing-service.js";

function fail(code:string,statusCode=409):never{throw Object.assign(new Error(code),{statusCode});}
export function normalizeSubscriptionRefundFailureCode(value:string){const code=value.trim().toUpperCase();if(!/^[A-Z][A-Z0-9_]{2,79}$/.test(code))fail("INVALID_REFUND_FAILURE_CODE",400);return code;}
const safeCode=/^[a-z][a-z0-9_.-]{1,99}$/;
export function normalizeSubscriptionPaymentFailureCode(value:string){const code=value.trim().toUpperCase();if(!/^[A-Z][A-Z0-9_]{2,79}$/.test(code))fail("INVALID_PAYMENT_FAILURE_CODE",400);return code;}
export async function listPlans(){
 return sequelize.query(`SELECT p.id,p.code,p.name,p.description,p.billing_interval,p.currency_code,p.price_minor::text,
  p.is_active,COALESCE(jsonb_object_agg(e.feature_code,jsonb_build_object('enabled',e.enabled,'limit',e.limit_value))
   FILTER(WHERE e.id IS NOT NULL),'{}'::jsonb) AS entitlements
  FROM platform.subscription_plans p LEFT JOIN platform.plan_entitlements e ON e.plan_id=p.id
  GROUP BY p.id ORDER BY p.price_minor`,{type:QueryTypes.SELECT});
}
export async function savePlan(input:{code:string;name:string;description?:string|null;interval:"monthly"|"yearly";currencyCode:string;priceMinor:string;active:boolean;entitlements:Record<string,{enabled:boolean;limit:number|null}>}){
 if(!safeCode.test(input.code)||!/^[A-Z]{3}$/.test(input.currencyCode)||!/^\d{1,14}$/.test(input.priceMinor))fail("INVALID_PLAN",400);
 return sequelize.transaction(async tx=>{
  const rows=await sequelize.query<any>(`INSERT INTO platform.subscription_plans(code,name,description,billing_interval,currency_code,price_minor,is_active)
   VALUES(:code,:name,:description,:interval,:currency,:price,:active)
   ON CONFLICT(code) DO UPDATE SET name=EXCLUDED.name,description=EXCLUDED.description,billing_interval=EXCLUDED.billing_interval,
   currency_code=EXCLUDED.currency_code,price_minor=EXCLUDED.price_minor,is_active=EXCLUDED.is_active,updated_at=now()
   RETURNING id,code,name`,{replacements:{...input,description:input.description??null,interval:input.interval,currency:input.currencyCode,price:input.priceMinor,active:input.active},type:QueryTypes.SELECT,transaction:tx});
  for(const [feature,value] of Object.entries(input.entitlements)){
   if(!safeCode.test(feature)||value.limit!==null&&(!Number.isSafeInteger(value.limit)||value.limit<0))fail("INVALID_ENTITLEMENT",400);
   await sequelize.query(`INSERT INTO platform.plan_entitlements(plan_id,feature_code,enabled,limit_value)
    VALUES(:id,:feature,:enabled,:limit) ON CONFLICT(plan_id,feature_code) DO UPDATE
    SET enabled=EXCLUDED.enabled,limit_value=EXCLUDED.limit_value`,{replacements:{id:rows[0].id,feature,enabled:value.enabled,limit:value.limit},transaction:tx});
  }
  return rows[0];
 });
}
export async function getSubscription(tenantId:string){
 const rows=await sequelize.query<any>(`SELECT s.*,p.code plan_code,p.name plan_name,p.currency_code,p.price_minor::text
 FROM platform.tenant_subscriptions s JOIN platform.subscription_plans p ON p.id=s.plan_id
 WHERE s.tenant_id=:tenantId ORDER BY s.created_at DESC LIMIT 1`,{replacements:{tenantId},type:QueryTypes.SELECT});
 if(!rows.length)fail("SUBSCRIPTION_NOT_FOUND",404);
 const ent=await sequelize.query<any>(`SELECT feature_code,enabled,limit_value::text FROM platform.plan_entitlements WHERE plan_id=(SELECT plan_id FROM platform.tenant_subscriptions WHERE id=:id)`,
 {replacements:{id:rows[0].id},type:QueryTypes.SELECT});
 return {...rows[0],entitlements:ent};
}
export async function recordUsage(input:{tenantId:string;metric:string;quantity:number;idempotencyKey:string;metadata?:unknown}){
 if(!safeCode.test(input.metric)||!Number.isSafeInteger(input.quantity)||input.quantity<=0||input.quantity>1000000000||input.idempotencyKey.trim().length<8)fail("INVALID_USAGE_EVENT",400);
 return sequelize.transaction(async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtext(:key))",{replacements:{key:input.tenantId+":"+input.metric+":"+input.idempotencyKey},transaction:tx});
  const prior=await sequelize.query<any>(`SELECT quantity FROM platform.tenant_usage_events
   WHERE tenant_id=:tenantId AND metric_code=:metric AND idempotency_key=:key`,
   {replacements:{tenantId:input.tenantId,metric:input.metric,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(Number(prior[0].quantity)!==input.quantity)fail("USAGE_IDEMPOTENCY_CONFLICT",409);return {recorded:false,replayed:true};}
  const ent=await sequelize.query<any>(`SELECT s.id,s.status,s.grace_ends_at,e.enabled,e.limit_value::text
   FROM platform.tenant_subscriptions s JOIN platform.plan_entitlements e ON e.plan_id=s.plan_id AND e.feature_code=:metric
   WHERE s.tenant_id=:tenantId AND s.id=(SELECT id FROM platform.tenant_subscriptions WHERE tenant_id=:tenantId ORDER BY created_at DESC LIMIT 1)
   AND s.status IN ('trialing','active','past_due') FOR UPDATE OF s`,
   {replacements:{tenantId:input.tenantId,metric:input.metric},type:QueryTypes.SELECT,transaction:tx});
  if(!ent.length||ent[0].status==="past_due"&&(!ent[0].grace_ends_at||new Date(ent[0].grace_ends_at).getTime()<Date.now()))fail("FEATURE_NOT_ENTITLED",403);
  if(!ent[0].enabled)fail("FEATURE_NOT_ENTITLED",403);
  if(ent[0].limit_value!==null){
   const used=await sequelize.query<any>(`SELECT COALESCE(sum(quantity),0)::text used FROM platform.tenant_usage_events
    WHERE tenant_id=:tenantId AND metric_code=:metric AND occurred_at>=date_trunc('month',now())`,
    {replacements:{tenantId:input.tenantId,metric:input.metric},type:QueryTypes.SELECT,transaction:tx});
   if(BigInt(used[0].used)+BigInt(input.quantity)>BigInt(ent[0].limit_value))fail("PLAN_USAGE_LIMIT_EXCEEDED",403);
  }
  await sequelize.query(`INSERT INTO platform.tenant_usage_events(tenant_id,metric_code,quantity,idempotency_key,metadata)
   VALUES(:tenantId,:metric,:quantity,:key,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId:input.tenantId,metric:input.metric,quantity:input.quantity,key:input.idempotencyKey,metadata:JSON.stringify(input.metadata??{})},transaction:tx});
  return {recorded:true,replayed:false};
 });
}
export async function usageSummary(tenantId:string,from:Date,to:Date){
 if(!(from<to))fail("INVALID_USAGE_PERIOD",400);
 return sequelize.query(`SELECT metric_code,sum(quantity)::text quantity FROM platform.tenant_usage_events
 WHERE tenant_id=:tenantId AND occurred_at>=:from AND occurred_at<:to GROUP BY metric_code ORDER BY metric_code`,
 {replacements:{tenantId,from,to},type:QueryTypes.SELECT});
}
export async function createSubscriptionInvoice(input:{tenantId:string;actorUserId:string|null;from:Date;to:Date;taxMinor?:string;dueAt?:Date|null}){
 return sequelize.transaction(async tx=>{
  const sub=await sequelize.query<any>(`SELECT s.id,s.plan_id,s.current_period_start,s.current_period_end,p.name,p.price_minor::text,p.currency_code,p.billing_interval
   FROM platform.tenant_subscriptions s JOIN platform.subscription_plans p ON p.id=s.plan_id
   WHERE s.tenant_id=:tenantId AND s.status IN ('trialing','active','past_due') ORDER BY s.created_at DESC LIMIT 1 FOR UPDATE OF s`,
   {replacements:{tenantId:input.tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!sub.length)fail("BILLABLE_SUBSCRIPTION_NOT_FOUND",404);
  const s=sub[0],periodStart=input.from,periodEnd=input.to;
  if(!(periodStart<periodEnd)||(input.taxMinor!==undefined&&!/^\d{1,14}$/.test(input.taxMinor)))fail("INVALID_INVOICE_PERIOD",400);
  const existing=await sequelize.query<any>(`SELECT id,invoice_number,status FROM platform.subscription_invoices
   WHERE tenant_id=:tenantId AND subscription_id=:subscriptionId AND period_start=:from AND period_end=:to`,
   {replacements:{tenantId:input.tenantId,subscriptionId:s.id,from:periodStart,to:periodEnd},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length){
   const ready=await sequelize.query<any>(`SELECT EXISTS(SELECT 1 FROM platform.subscription_invoice_tax_snapshots WHERE invoice_id=:id)
     AND EXISTS(SELECT 1 FROM platform.ledger_journals WHERE source_type='subscription_invoice' AND source_id=:id) ready`,
     {replacements:{id:existing[0].id},type:QueryTypes.SELECT,transaction:tx});
   if(!ready[0]?.ready)fail("LEGACY_INVOICE_REISSUE_REQUIRED",409);
   return {...existing[0],replayed:true};
  }
  const amount=BigInt(s.price_minor);
  if(amount<=0n)fail("ZERO_VALUE_SUBSCRIPTION_INVOICE_NOT_REQUIRED",409);
  const invoiceDate=new Date();
  const taxSnapshot=await calculatePlatformInvoiceTaxInTransaction(tx,{tenantId:input.tenantId,taxableMinor:String(amount),invoiceDate});
  const tax=BigInt(taxSnapshot.taxMinor);
  if(input.taxMinor!==undefined&&BigInt(input.taxMinor)!==tax)fail("INVOICE_GST_AMOUNT_MISMATCH",409);
  const total=amount+tax;
  if(total>9223372036854775807n)fail("INVOICE_AMOUNT_OVERFLOW",400);
  const seq=await sequelize.query<any>(`SELECT nextval('platform.subscription_invoice_number_seq')::text n`,{type:QueryTypes.SELECT,transaction:tx});
  const number=`SaaS-${new Date().getUTCFullYear()}-${String(seq[0].n).padStart(8,"0")}`;
  const inv=await sequelize.query<any>(`INSERT INTO platform.subscription_invoices(tenant_id,subscription_id,invoice_number,status,currency_code,subtotal_minor,tax_minor,total_minor,period_start,period_end,due_at)
   VALUES(:tenantId,:subscriptionId,:number,'open',:currency,:subtotal,:tax,:total,:from,:to,:due) RETURNING id,invoice_number,status,total_minor::text`,
   {replacements:{tenantId:input.tenantId,subscriptionId:s.id,number,currency:s.currency_code,subtotal:String(amount),tax:String(tax),total:String(total),from:periodStart,to:periodEnd,due:input.dueAt??null},type:QueryTypes.SELECT,transaction:tx});
  await postPlatformInvoiceLedgerInTransaction(tx,{invoiceId:inv[0].id,tenantId:input.tenantId,subtotalMinor:String(amount),taxMinor:String(tax),totalMinor:String(total),currencyCode:s.currency_code,invoiceDate,actorUserId:input.actorUserId,taxSnapshot});
  await sequelize.query(`INSERT INTO platform.subscription_invoice_lines(invoice_id,description,quantity,unit_amount_minor,amount_minor)
   VALUES(:id,:description,1,:amount,:amount)`,{replacements:{id:inv[0].id,description:`${s.name} subscription`,amount:String(amount)},transaction:tx});
  if(tax>0n) await sequelize.query(`INSERT INTO platform.subscription_invoice_lines(invoice_id,description,quantity,unit_amount_minor,amount_minor)
   VALUES(:id,'GST per configured SAC and place-of-supply snapshot',1,:tax,:tax)`,{replacements:{id:inv[0].id,tax:String(tax)},transaction:tx});
  await sequelize.query(`INSERT INTO platform.audit_events(actor_user_id,tenant_id,event_type,entity_type,entity_id,metadata)
   VALUES(:actor,:tenantId,'subscription.invoice_created','subscription_invoice',:id,CAST(:meta AS jsonb))`,
   {replacements:{actor:input.actorUserId,tenantId:input.tenantId,id:inv[0].id,meta:JSON.stringify({periodStart,periodEnd,totalMinor:String(total)})},transaction:tx});
  return {...inv[0],replayed:false};
 });
}
export async function createPaymentAttempt(input:{tenantId:string;invoiceId:string;providerCode:string;idempotencyKey:string}){
 return sequelize.transaction(async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,tenant_id,total_minor::text,currency_code,status FROM platform.subscription_invoices WHERE id=:id AND tenant_id=:tenantId FOR UPDATE`,
   {replacements:{id:input.invoiceId,tenantId:input.tenantId},type:QueryTypes.SELECT,transaction:tx});
  const inv=rows[0];if(!inv)fail("INVOICE_NOT_FOUND",404);if(inv.status!=="open")fail("INVOICE_NOT_PAYABLE");
  const prior=await sequelize.query<any>(`SELECT id,status FROM platform.subscription_payment_attempts WHERE idempotency_key=:key`,
   {replacements:{key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length)return {...prior[0],replayed:true};
  const attempt=await sequelize.query<any>(`INSERT INTO platform.subscription_payment_attempts(invoice_id,provider_code,status,amount_minor,currency_code,idempotency_key)
   VALUES(:id,:provider,'pending',:amount,:currency,:key) RETURNING id,status,amount_minor::text,currency_code`,
   {replacements:{id:inv.id,provider:input.providerCode,amount:inv.total_minor,currency:inv.currency_code,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  return {...attempt[0],replayed:false};
 });
}
export async function failSubscriptionPayment(input:{providerCode:string;eventId:string;attemptId:string;amountMinor:string;currencyCode:string;failureCode:string;payloadHash:string}){
 const code=normalizeSubscriptionPaymentFailureCode(input.failureCode);
 return sequelize.transaction(async tx=>{
  const rows=await sequelize.query<any>(`SELECT a.*,i.tenant_id,i.status invoice_status FROM platform.subscription_payment_attempts a JOIN platform.subscription_invoices i ON i.id=a.invoice_id WHERE a.id=:id FOR UPDATE OF a,i`,{replacements:{id:input.attemptId},type:QueryTypes.SELECT,transaction:tx});
  const a=rows[0];if(!a||a.provider_code!==input.providerCode)fail("PAYMENT_ATTEMPT_NOT_FOUND",404);
  if(String(a.amount_minor)!==input.amountMinor||String(a.currency_code)!==input.currencyCode)fail("PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH",400);
  if(a.status==="failed"){if(a.last_provider_event_id===input.eventId&&a.last_payload_hash===input.payloadHash)return {status:"failed",replayed:true};fail("PAYMENT_ATTEMPT_ALREADY_FAILED",409);}
  if(a.status==="succeeded")fail("PAYMENT_ALREADY_SETTLED",409);
  if(a.status!=="pending"||a.invoice_status!=="open")fail("PAYMENT_ATTEMPT_NOT_FAILABLE",409);
  const prior=await sequelize.query<any>(`SELECT payload_hash,entity_type,entity_id FROM platform.provider_webhook_events WHERE provider_code=:provider AND provider_event_id=:event`,{replacements:{provider:input.providerCode,event:input.eventId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].payload_hash!==input.payloadHash)fail("PROVIDER_EVENT_PAYLOAD_CONFLICT",409);if(prior[0].entity_type!=="subscription_payment"||prior[0].entity_id!==a.id)fail("PROVIDER_EVENT_ENTITY_CONFLICT",409);fail("PROVIDER_EVENT_ALREADY_PROCESSED",409);}
  await sequelize.query(`INSERT INTO platform.provider_webhook_events(provider_code,provider_event_id,payload_hash,entity_type,entity_id) VALUES(:provider,:event,:hash,'subscription_payment',:attemptId)`,{replacements:{provider:input.providerCode,event:input.eventId,hash:input.payloadHash,attemptId:a.id},transaction:tx});
  await sequelize.query(`UPDATE platform.subscription_payment_attempts SET status='failed',failure_code=:code,failed_at=now(),last_provider_event_id=:event,last_payload_hash=:hash WHERE id=:id`,{replacements:{code,event:input.eventId,hash:input.payloadHash,id:a.id},transaction:tx});
  await sequelize.query(`INSERT INTO platform.audit_events(actor_user_id,tenant_id,event_type,entity_type,entity_id,metadata) VALUES(NULL,:tenantId,'subscription.payment_failed','subscription_payment_attempt',:id,CAST(:meta AS jsonb))`,{replacements:{tenantId:a.tenant_id,id:a.id,meta:JSON.stringify({providerCode:a.provider_code,failureCode:code,eventId:input.eventId,amountMinor:String(a.amount_minor)})},transaction:tx});
  return {status:"failed",replayed:false};
 });
}
export async function confirmSubscriptionPayment(input:{providerCode:string;eventId:string;attemptId:string;providerReference:string;amountMinor:string;currencyCode:string;payloadHash:string}){
 return sequelize.transaction(async tx=>{
  const attempt=await sequelize.query<any>(`SELECT a.*,i.id invoice_id,i.tenant_id,i.subscription_id,i.period_end,i.invoice_kind,i.status invoice_status,s.status subscription_status FROM platform.subscription_payment_attempts a
   JOIN platform.subscription_invoices i ON i.id=a.invoice_id JOIN platform.tenant_subscriptions s ON s.id=i.subscription_id WHERE a.id=:id FOR UPDATE OF a,i,s`,
   {replacements:{id:input.attemptId},type:QueryTypes.SELECT,transaction:tx});
  const a=attempt[0];if(!a||a.provider_code!==input.providerCode)fail("PAYMENT_ATTEMPT_NOT_FOUND",404);
  if(a.status==="succeeded")return {status:"succeeded",replayed:true};
  if(a.status!=="pending"||a.invoice_status!=="open")fail("PAYMENT_ATTEMPT_NOT_CONFIRMABLE");
  if(String(a.amount_minor)!==input.amountMinor||String(a.currency_code)!==input.currencyCode)fail("PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH",400);
  const ledgerReady=await sequelize.query<any>(`SELECT EXISTS(SELECT 1 FROM platform.subscription_invoice_tax_snapshots WHERE invoice_id=:invoiceId)
    AND EXISTS(SELECT 1 FROM platform.ledger_journals WHERE source_type='subscription_invoice' AND source_id=:invoiceId) ready`,
    {replacements:{invoiceId:a.invoice_id},type:QueryTypes.SELECT,transaction:tx});
  if(!ledgerReady[0]?.ready)fail("PLATFORM_INVOICE_LEDGER_NOT_POSTED",409);
  const ev=await sequelize.query<any>(`INSERT INTO platform.provider_webhook_events(provider_code,provider_event_id,payload_hash)
   VALUES(:provider,:event,:hash) ON CONFLICT(provider_code,provider_event_id) DO NOTHING RETURNING id`,
   {replacements:{provider:input.providerCode,event:input.eventId,hash:input.payloadHash},type:QueryTypes.SELECT,transaction:tx});
  if(!ev.length)fail("DUPLICATE_PROVIDER_EVENT");
  await sequelize.query(`UPDATE platform.subscription_payment_attempts SET status='succeeded',provider_reference=:ref,confirmed_at=now() WHERE id=:id`,
   {replacements:{ref:input.providerReference,id:a.id},transaction:tx});
  await sequelize.query(`UPDATE platform.subscription_invoices SET status='paid',paid_at=now() WHERE id=:id`,
   {replacements:{id:a.invoice_id},transaction:tx});
  await postPlatformPaymentLedgerInTransaction(tx,{paymentAttemptId:a.id,invoiceId:a.invoice_id,tenantId:a.tenant_id,amountMinor:String(a.amount_minor),currencyCode:String(a.currency_code)});
  if(["cancelled","expired"].includes(String(a.subscription_status)))fail("PAYMENT_SUBSCRIPTION_NOT_REACTIVATABLE",409);
  await sequelize.query(`UPDATE platform.tenant_subscriptions SET status='active',grace_ends_at=NULL,
   current_period_end=GREATEST(current_period_end,:periodEnd),updated_at=now()
   WHERE id=:subscriptionId`,
   {replacements:{periodEnd:a.period_end,subscriptionId:a.subscription_id},transaction:tx});
  if(a.invoice_kind==="proration"){
   const changes=await sequelize.query<any>(`SELECT id,to_plan_id FROM platform.subscription_plan_changes
    WHERE proration_invoice_id=:invoiceId AND status='pending_payment' FOR UPDATE`,
    {replacements:{invoiceId:a.invoice_id},type:QueryTypes.SELECT,transaction:tx});
   if(!changes.length)fail("PRORATION_PLAN_CHANGE_NOT_FOUND",409);
   await sequelize.query(`UPDATE platform.tenant_subscriptions SET plan_id=:planId,updated_at=now() WHERE id=:subscriptionId`,
    {replacements:{planId:changes[0].to_plan_id,subscriptionId:a.subscription_id},transaction:tx});
   await sequelize.query(`UPDATE platform.subscription_plan_changes SET status='applied',applied_at=now() WHERE id=:id`,
    {replacements:{id:changes[0].id},transaction:tx});
   await sequelize.query(`INSERT INTO platform.audit_events(actor_user_id,tenant_id,event_type,entity_type,entity_id,metadata)
    VALUES(NULL,:tenantId,'subscription.plan_change_proration_paid','subscription_plan_change',:id,CAST(:meta AS jsonb))`,
    {replacements:{tenantId:a.tenant_id,id:changes[0].id,meta:JSON.stringify({invoiceId:a.invoice_id,toPlanId:changes[0].to_plan_id})},transaction:tx});
  }
  await sequelize.query(`UPDATE tenant.tenants SET status='active',updated_at=now() WHERE id=:tenantId AND status='suspended'`,
   {replacements:{tenantId:a.tenant_id},transaction:tx});
  if(["past_due","suspended"].includes(String(a.subscription_status))){
   await enqueueSubscriptionBillingNoticeInTransaction(tx,{tenantId:a.tenant_id,subscriptionId:a.subscription_id,
    invoiceId:a.invoice_id,stage:"subscription_reactivated",templateCode:"SAAS_SUBSCRIPTION_REACTIVATED",
    payload:{invoiceId:a.invoice_id,periodEnd:a.period_end}});
  }
  return {status:"succeeded",replayed:false};
 });
}
export async function failSubscriptionRefund(input:{providerCode:string;eventId:string;refundAttemptId:string;amountMinor:string;currencyCode:string;failureCode:string;payloadHash:string}){
 const code=normalizeSubscriptionRefundFailureCode(input.failureCode);
 return sequelize.transaction(async tx=>{
  const rows=await sequelize.query<any>(`SELECT r.*,c.id credit_note_id,i.tenant_id,i.currency_code invoice_currency
   FROM platform.subscription_refund_attempts r
   JOIN platform.subscription_credit_notes c ON c.id=r.credit_note_id
   JOIN platform.subscription_invoices i ON i.id=c.invoice_id
   WHERE r.id=:id FOR UPDATE OF r,c,i`,
   {replacements:{id:input.refundAttemptId},type:QueryTypes.SELECT,transaction:tx});
  const r=rows[0];if(!r||r.provider_code!==input.providerCode)fail("REFUND_ATTEMPT_NOT_FOUND",404);
  if(String(r.amount_minor)!==input.amountMinor||String(r.currency_code)!==input.currencyCode)fail("REFUND_AMOUNT_OR_CURRENCY_MISMATCH",400);
  if(r.status==="failed"){
   if(r.last_provider_event_id===input.eventId&&r.last_payload_hash===input.payloadHash)return {status:"failed",failureCode:r.failure_code,replayed:true};
   fail("REFUND_ATTEMPT_ALREADY_FAILED");
  }
  if(r.status==="succeeded")fail("REFUND_ALREADY_SETTLED");
  if(r.status!=="pending")fail("REFUND_ATTEMPT_NOT_CONFIRMABLE");
  const prior=await sequelize.query<any>(`SELECT payload_hash,entity_type,entity_id FROM platform.provider_webhook_events
   WHERE provider_code=:provider AND provider_event_id=:event`,
   {replacements:{provider:input.providerCode,event:input.eventId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){
   if(prior[0].payload_hash!==input.payloadHash)fail("PROVIDER_EVENT_PAYLOAD_CONFLICT",409);
   if(prior[0].entity_type!=="subscription_refund"||prior[0].entity_id!==r.id)fail("PROVIDER_EVENT_ENTITY_CONFLICT",409);
   fail("PROVIDER_EVENT_ALREADY_PROCESSED",409);
  }
  const ev=await sequelize.query<any>(`INSERT INTO platform.provider_webhook_events(provider_code,provider_event_id,payload_hash,entity_type,entity_id)
   VALUES(:provider,:event,:hash,'subscription_refund',:attemptId) ON CONFLICT(provider_code,provider_event_id) DO NOTHING RETURNING id`,
   {replacements:{provider:input.providerCode,event:input.eventId,hash:input.payloadHash,attemptId:r.id},type:QueryTypes.SELECT,transaction:tx});
  if(!ev.length)fail("DUPLICATE_PROVIDER_EVENT");
  await sequelize.query(`UPDATE platform.subscription_refund_attempts
   SET status='failed',failure_code=:code,failed_at=now(),last_provider_event_id=:event,last_payload_hash=:hash
   WHERE id=:id`,
   {replacements:{code,event:input.eventId,hash:input.payloadHash,id:r.id},transaction:tx});
  await sequelize.query(`INSERT INTO platform.audit_events(actor_user_id,tenant_id,event_type,entity_type,entity_id,metadata)
   VALUES(NULL,:tenantId,'subscription.refund_failed','subscription_refund',:id,CAST(:meta AS jsonb))`,
   {replacements:{tenantId:r.tenant_id,id:r.id,meta:JSON.stringify({creditNoteId:r.credit_note_id,amountMinor:String(r.amount_minor),providerCode:r.provider_code,failureCode:code,eventId:input.eventId})},transaction:tx});
  return {status:"failed",failureCode:code,replayed:false};
 });
}

export async function verifyProviderSignature(raw:Buffer|undefined,signature:string,secret:string){
 if(!raw||!/^[a-f0-9]{64}$/i.test(signature))return false;
 const expected=createHmac("sha256",secret).update(raw).digest(),provided=Buffer.from(signature,"hex");
 return provided.length===expected.length&&timingSafeEqual(provided,expected);
}
export async function addTenantDomain(tenantId:string,domain:string){
 const normalized=domain.trim().toLowerCase();
 if(normalized.length>253||!/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}$/.test(normalized))fail("INVALID_DOMAIN",400);
 const token=randomBytes(16).toString("hex");
 const rows=await sequelize.query<any>(`INSERT INTO platform.tenant_domains(tenant_id,domain_name,status,verification_token)
 VALUES(:tenantId,:domain,'pending',:token) RETURNING id,domain_name,status,verification_token`,
 {replacements:{tenantId,domain:normalized,token},type:QueryTypes.SELECT});
 return {...rows[0],verificationRecord:{type:"TXT",name:`_supermarket-verify.${normalized}`,value:token}};
}
export async function verifyTenantDomain(tenantId:string,id:string,token:string){
 const rows=await sequelize.query<any>(`SELECT id,domain_name,status,verification_token FROM platform.tenant_domains
 WHERE id=:id AND tenant_id=:tenantId`,{replacements:{id,tenantId},type:QueryTypes.SELECT});
 if(!rows.length)fail("DOMAIN_VERIFICATION_FAILED",400);
 const domain=String(rows[0].domain_name).trim().toLowerCase();
 if(rows[0].status==="verified"||rows[0].status==="active")return {id:rows[0].id,domain_name:domain,status:rows[0].status,verified_at:null,replayed:true};
 if(rows[0].status!=="pending"||String(rows[0].verification_token)!==token)fail("DOMAIN_VERIFICATION_FAILED",400);
 const host=`_supermarket-verify.${domain}`;
 let records:string[][]=[];
 try{records=await resolveTxt(host);}catch(error:any){
  if(!["ENODATA","ENOTFOUND","EAI_AGAIN","ETIMEOUT","ESERVFAIL","EREFUSED"].includes(String(error?.code??"")))throw error;
 }
 if(!records.some(parts=>parts.join("").trim()===token))fail("DOMAIN_DNS_CHALLENGE_NOT_FOUND",409);
 const verified=await sequelize.query<any>(`UPDATE platform.tenant_domains SET status='verified',verified_at=now()
 WHERE id=:id AND tenant_id=:tenantId AND verification_token=:token AND status='pending'
 RETURNING id,domain_name,status,verified_at`,{replacements:{id,tenantId,token},type:QueryTypes.SELECT});
 if(!verified.length)fail("DOMAIN_VERIFICATION_STATE_CHANGED",409);
 return {...verified[0],replayed:false};
}

export async function setTenantFlag(tenantId:string,flagCode:string,enabled:boolean){
 const known=await sequelize.query<any>(`SELECT flag_code FROM platform.feature_flags WHERE flag_code=:flag`,{replacements:{flag:flagCode},type:QueryTypes.SELECT});
 if(!known.length)fail("FEATURE_FLAG_NOT_FOUND",404);
 if(flagCode==="ai_features"&&enabled)fail("AI_FEATURES_DISABLED_BY_DEFAULT",403);
 const rows=await sequelize.query<any>(`INSERT INTO platform.tenant_feature_flags(tenant_id,flag_code,enabled)
 VALUES(:tenantId,:flag, :enabled) ON CONFLICT(tenant_id,flag_code) DO UPDATE SET enabled=EXCLUDED.enabled,updated_at=now()
 RETURNING flag_code,enabled`,{replacements:{tenantId,flag:flagCode,enabled},type:QueryTypes.SELECT});
 return rows[0];
}
export async function tenantUsageLimits(tenantId:string){
 return sequelize.query(`SELECT e.feature_code,e.enabled,e.limit_value::text,
 COALESCE((SELECT sum(u.quantity) FROM platform.tenant_usage_events u WHERE u.tenant_id=:tenantId AND u.metric_code=e.feature_code
 AND u.occurred_at>=date_trunc('month',now())),0)::text used
 FROM platform.tenant_subscriptions s JOIN platform.plan_entitlements e ON e.plan_id=s.plan_id
 WHERE s.tenant_id=:tenantId AND s.status IN ('trialing','active','past_due')
 AND s.id=(SELECT id FROM platform.tenant_subscriptions WHERE tenant_id=:tenantId ORDER BY created_at DESC LIMIT 1)`,
 {replacements:{tenantId},type:QueryTypes.SELECT});
}

export async function platformCommercializationOverview(){
 return sequelize.query(`SELECT
 (SELECT count(*)::int FROM tenant.tenants) tenant_count,
 (SELECT count(*)::int FROM tenant.tenants WHERE status='active') active_tenants,
 (SELECT count(*)::int FROM platform.tenant_subscriptions WHERE status='trialing') trials,
 (SELECT count(*)::int FROM platform.tenant_subscriptions WHERE status='past_due') past_due,
 (SELECT count(*)::int FROM platform.subscription_invoices WHERE status='open') open_invoices,
 (SELECT COALESCE(sum(total_minor),0)::text FROM platform.subscription_invoices WHERE status='paid' AND paid_at>=date_trunc('month',now())) paid_this_month_minor`,
 {type:QueryTypes.SELECT});
}
export async function runSubscriptionLifecycle(actorUserId:string){
 return sequelize.transaction(async tx=>{
  const past=await sequelize.query<any>(`UPDATE platform.tenant_subscriptions s SET status='past_due',grace_ends_at=COALESCE(grace_ends_at,now()+interval '7 days'),updated_at=now(),updated_by=:actor
   WHERE s.status='active' AND EXISTS(SELECT 1 FROM platform.subscription_invoices i WHERE i.subscription_id=s.id AND i.status='open' AND i.due_at<now())
   RETURNING s.id,s.tenant_id`,{replacements:{actor:actorUserId},type:QueryTypes.SELECT,transaction:tx});
  const suspended=await sequelize.query<any>(`UPDATE platform.tenant_subscriptions SET status='suspended',updated_at=now(),updated_by=:actor
   WHERE status='past_due' AND grace_ends_at IS NOT NULL AND grace_ends_at<now() RETURNING id,tenant_id`,
   {replacements:{actor:actorUserId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`UPDATE tenant.tenants t SET status='suspended',updated_at=now()
   WHERE EXISTS(SELECT 1 FROM platform.tenant_subscriptions s WHERE s.tenant_id=t.id AND s.status='suspended')
   AND t.status='active'`,{transaction:tx});
  const expired=await sequelize.query<any>(`UPDATE platform.tenant_subscriptions SET status='expired',updated_at=now(),updated_by=:actor
   WHERE status='trialing' AND trial_ends_at IS NOT NULL AND trial_ends_at<now() RETURNING id,tenant_id`,
   {replacements:{actor:actorUserId},type:QueryTypes.SELECT,transaction:tx});
  return {markedPastDue:past.length,suspended:suspended.length,expired:expired.length};
 });
}
export async function createCreditNote(input:{invoiceId:string;amountMinor:string;reason:string;idempotencyKey:string;actorUserId:string}){
 if(!/^\d{1,14}$/.test(input.amountMinor)||BigInt(input.amountMinor)<=0n||input.reason.trim().length<5||input.idempotencyKey.trim().length<8)fail("INVALID_CREDIT_NOTE",400);
 return sequelize.transaction(async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtext(:key))",{replacements:{key:input.idempotencyKey},transaction:tx});
  const priorNote=await sequelize.query<any>(`SELECT id,invoice_id,amount_minor::text FROM platform.subscription_credit_notes WHERE idempotency_key=:key`,
   {replacements:{key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(priorNote.length){
   if(priorNote[0].invoice_id!==input.invoiceId||String(priorNote[0].amount_minor)!==input.amountMinor)fail("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_CREDIT",409);
   return {...priorNote[0],replayed:true};
  }
  const rows=await sequelize.query<any>(`SELECT id,tenant_id,total_minor::text,status FROM platform.subscription_invoices WHERE id=:id FOR UPDATE`,
   {replacements:{id:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("INVOICE_NOT_FOUND",404);
  const prior=await sequelize.query<any>(`SELECT COALESCE(sum(amount_minor),0)::text amount FROM platform.subscription_credit_notes WHERE invoice_id=:id`,
   {replacements:{id:input.invoiceId},type:QueryTypes.SELECT,transaction:tx});
  if(BigInt(prior[0].amount)+BigInt(input.amountMinor)>BigInt(rows[0].total_minor))fail("CREDIT_NOTE_EXCEEDS_INVOICE");
  const note=await sequelize.query<any>(`INSERT INTO platform.subscription_credit_notes(invoice_id,amount_minor,reason,created_by,idempotency_key)
   VALUES(:id,:amount,:reason,:actor,:key) RETURNING id,amount_minor::text`,
   {replacements:{id:input.invoiceId,amount:input.amountMinor,reason:input.reason,actor:input.actorUserId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  await postPlatformCreditNoteLedgerInTransaction(tx,{creditNoteId:note[0].id,invoiceId:input.invoiceId,tenantId:rows[0].tenant_id,amountMinor:input.amountMinor,actorUserId:input.actorUserId});
  await sequelize.query(`INSERT INTO platform.audit_events(actor_user_id,tenant_id,event_type,entity_type,entity_id,metadata)
   VALUES(:actor,:tenantId,'subscription.credit_note_created','subscription_credit_note',:id,CAST(:meta AS jsonb))`,
   {replacements:{actor:input.actorUserId,tenantId:rows[0].tenant_id,id:note[0].id,meta:JSON.stringify({invoiceId:input.invoiceId,amountMinor:input.amountMinor,reason:input.reason})},transaction:tx});
  return note[0];
 });
}

export async function createSubscriptionRefundAttempt(input:{creditNoteId:string;providerCode:string;amountMinor:string;idempotencyKey:string}) {
 if(!/^\d{1,14}$/.test(input.amountMinor)||BigInt(input.amountMinor)<=0n||input.idempotencyKey.trim().length<8)fail("INVALID_REFUND_AMOUNT",400);
 return sequelize.transaction(async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtext(:key))",{replacements:{key:input.idempotencyKey},transaction:tx});
  const notes=await sequelize.query<any>(`SELECT c.id,c.amount_minor::text,i.tenant_id,i.currency_code,i.status
   FROM platform.subscription_credit_notes c JOIN platform.subscription_invoices i ON i.id=c.invoice_id
   WHERE c.id=:id FOR UPDATE OF c,i`,{replacements:{id:input.creditNoteId},type:QueryTypes.SELECT,transaction:tx});
  const note=notes[0];if(!note)fail("CREDIT_NOTE_NOT_FOUND",404);
  if(note.status!=="paid")fail("REFUND_REQUIRES_PAID_INVOICE",409);
  const ledgerReady=await sequelize.query<any>(`SELECT EXISTS(SELECT 1 FROM platform.ledger_journals WHERE source_type='subscription_credit_note' AND source_id=:creditNoteId) ready`,
   {replacements:{creditNoteId:input.creditNoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!ledgerReady[0]?.ready)fail("CREDIT_NOTE_LEDGER_NOT_POSTED",409);
  const prior=await sequelize.query<any>(`SELECT id,credit_note_id,status,amount_minor::text FROM platform.subscription_refund_attempts
   WHERE idempotency_key=:key`,{replacements:{key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].credit_note_id!==input.creditNoteId||String(prior[0].amount_minor)!==input.amountMinor)fail("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REFUND",409);return {...prior[0],replayed:true};}
  const totals=await sequelize.query<any>(`SELECT COALESCE(sum(amount_minor),0)::text amount
   FROM platform.subscription_refund_attempts WHERE credit_note_id=:id AND status IN ('pending','succeeded')`,
   {replacements:{id:input.creditNoteId},type:QueryTypes.SELECT,transaction:tx});
  if(BigInt(totals[0].amount)+BigInt(input.amountMinor)>BigInt(note.amount_minor))fail("REFUND_EXCEEDS_CREDIT_NOTE",409);
  const rows=await sequelize.query<any>(`INSERT INTO platform.subscription_refund_attempts
   (credit_note_id,provider_code,status,amount_minor,currency_code,idempotency_key)
   VALUES(:creditNoteId,:provider,'pending',:amount,:currency,:key)
   RETURNING id,status,amount_minor::text,currency_code`,
   {replacements:{creditNoteId:input.creditNoteId,provider:input.providerCode,amount:input.amountMinor,currency:note.currency_code,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  return {...rows[0],replayed:false};
 });
}
export async function confirmSubscriptionRefund(input:{providerCode:string;eventId:string;refundAttemptId:string;providerReference:string;amountMinor:string;currencyCode:string;payloadHash:string}) {
 return sequelize.transaction(async tx=>{
  const rows=await sequelize.query<any>(`SELECT r.*,c.id credit_note_id,i.tenant_id,i.currency_code invoice_currency
   FROM platform.subscription_refund_attempts r
   JOIN platform.subscription_credit_notes c ON c.id=r.credit_note_id
   JOIN platform.subscription_invoices i ON i.id=c.invoice_id
   WHERE r.id=:id FOR UPDATE OF r,c,i`,
   {replacements:{id:input.refundAttemptId},type:QueryTypes.SELECT,transaction:tx});
  const r=rows[0];if(!r||r.provider_code!==input.providerCode)fail("REFUND_ATTEMPT_NOT_FOUND",404);
  if(r.status==="succeeded"){
   if(r.last_provider_event_id===input.eventId&&r.last_payload_hash===input.payloadHash)return {status:"succeeded",replayed:true};
   fail("REFUND_ALREADY_SETTLED");
  }
  if(r.status==="failed"){
   if(r.last_provider_event_id===input.eventId&&r.last_payload_hash===input.payloadHash)return {status:"failed",replayed:true};
   fail("REFUND_ATTEMPT_ALREADY_FAILED");
  }
  if(r.status!=="pending")fail("REFUND_ATTEMPT_NOT_CONFIRMABLE");
  if(String(r.amount_minor)!==input.amountMinor||String(r.currency_code)!==input.currencyCode)fail("REFUND_AMOUNT_OR_CURRENCY_MISMATCH",400);
  const priorEvent=await sequelize.query<any>(`SELECT payload_hash,entity_type,entity_id FROM platform.provider_webhook_events
   WHERE provider_code=:provider AND provider_event_id=:event`,
   {replacements:{provider:input.providerCode,event:input.eventId},type:QueryTypes.SELECT,transaction:tx});
  if(priorEvent.length){
   if(priorEvent[0].payload_hash!==input.payloadHash)fail("PROVIDER_EVENT_PAYLOAD_CONFLICT",409);
   if(priorEvent[0].entity_type!=="subscription_refund"||priorEvent[0].entity_id!==r.id)fail("PROVIDER_EVENT_ENTITY_CONFLICT",409);
   fail("PROVIDER_EVENT_ALREADY_PROCESSED",409);
  }
  const ev=await sequelize.query<any>(`INSERT INTO platform.provider_webhook_events(provider_code,provider_event_id,payload_hash,entity_type,entity_id)
   VALUES(:provider,:event,:hash,'subscription_refund',:attemptId) ON CONFLICT(provider_code,provider_event_id) DO NOTHING RETURNING id`,
   {replacements:{provider:input.providerCode,event:input.eventId,hash:input.payloadHash,attemptId:r.id},type:QueryTypes.SELECT,transaction:tx});
  if(!ev.length)fail("DUPLICATE_PROVIDER_EVENT");
  await sequelize.query(`UPDATE platform.subscription_refund_attempts
   SET status='succeeded',provider_reference=:reference,confirmed_at=now(),last_provider_event_id=:event,last_payload_hash=:hash
   WHERE id=:id`,
   {replacements:{reference:input.providerReference,event:input.eventId,hash:input.payloadHash,id:r.id},transaction:tx});
  await postPlatformRefundSettlementLedgerInTransaction(tx,{refundAttemptId:r.id,creditNoteId:r.credit_note_id,
   tenantId:r.tenant_id,amountMinor:String(r.amount_minor),currencyCode:String(r.currency_code)});
  await sequelize.query(`INSERT INTO platform.audit_events(actor_user_id,tenant_id,event_type,entity_type,entity_id,metadata)
   VALUES(NULL,:tenantId,'subscription.refund_settled','subscription_refund',:id,CAST(:meta AS jsonb))`,
   {replacements:{tenantId:r.tenant_id,id:r.id,meta:JSON.stringify({creditNoteId:r.credit_note_id,amountMinor:String(r.amount_minor),providerCode:r.provider_code})},transaction:tx});
  return {status:"succeeded",replayed:false};
 });
}

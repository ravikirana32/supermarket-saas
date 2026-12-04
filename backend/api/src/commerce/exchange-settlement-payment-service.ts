import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {createRazorpayPaymentLink} from "./razorpay-payment-service.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
export async function createOrderExchangeSettlementPaymentSession(tenantId:string,userId:string,quoteId:string,orderId:string,config:{keyId:string;keySecret:string;returnUrl:string;callbackUrl:string}){
 const claim=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT s.id AS "settlementId",s.status,s.settlement_type AS "settlementType",s.amount_minor::text AS "amountMinor",
   s.currency_code AS "currencyCode",s.provider_code AS "providerCode",s.provider_reference AS "providerReference",
   q.id AS "quoteId",q.order_id AS "orderId",q.store_id AS "storeId",o.order_number AS "orderNumber",
   c.display_name AS "customerName",c.email AS "customerEmail",c.phone AS "customerPhone",c.user_id AS "customerUserId"
   FROM commerce.order_exchange_settlements s JOIN commerce.order_exchange_quotes q ON q.id=s.quote_id AND q.tenant_id=s.tenant_id
   JOIN commerce.orders o ON o.id=q.order_id AND o.tenant_id=q.tenant_id
   JOIN commerce.customers c ON c.id=q.customer_id AND c.tenant_id=q.tenant_id
   WHERE s.tenant_id=:tenantId AND q.id=:quoteId FOR UPDATE OF s,q`,
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length||rows[0].orderId!==orderId)fail("ORDER_EXCHANGE_SETTLEMENT_NOT_FOUND",404);
  const x=rows[0];if(x.customerUserId!==userId)fail("ORDER_EXCHANGE_SETTLEMENT_NOT_FOUND",404);
  if(x.settlementType!=="customer_due"||!["payment_due","payment_pending"].includes(x.status))fail("EXCHANGE_CUSTOMER_PAYMENT_NOT_DUE",409);
  if(String(x.currencyCode).trim().toUpperCase()!=="INR"||BigInt(x.amountMinor)<100n)fail("EXCHANGE_PAYMENT_AMOUNT_NOT_SUPPORTED",409);
  const prior=await sequelize.query<any>(`SELECT id,provider_session_id AS "sessionId",checkout_url AS "checkoutUrl",expires_at AS "expiresAt",status
   FROM commerce.order_exchange_settlement_payment_attempts WHERE tenant_id=:tenantId AND settlement_id=:settlementId
   ORDER BY attempt_number DESC LIMIT 1 FOR UPDATE`,
   {replacements:{tenantId,settlementId:x.settlementId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length&&["unknown","requesting"].includes(prior[0].status))fail("EXCHANGE_PAYMENT_LINK_OUTCOME_UNKNOWN_REQUIRES_RECONCILIATION",503);
  if(prior.length&&prior[0].status==="ready"&&new Date(prior[0].expiresAt).getTime()>Date.now()+15000)
   return {replayed:true,settlementId:x.settlementId,attemptId:prior[0].id,sessionId:prior[0].sessionId,checkoutUrl:prior[0].checkoutUrl,expiresAt:prior[0].expiresAt};
  if(prior.length&&prior[0].status==="ready")await sequelize.query("UPDATE commerce.order_exchange_settlement_payment_attempts SET status='expired',updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:prior[0].id},transaction:tx});
  const count=await sequelize.query<any>("SELECT COALESCE(max(attempt_number),0)::int AS n FROM commerce.order_exchange_settlement_payment_attempts WHERE tenant_id=:tenantId AND settlement_id=:settlementId",
   {replacements:{tenantId,settlementId:x.settlementId},type:QueryTypes.SELECT,transaction:tx});
  const attempt=Number(count[0].n)+1,referenceId=("exch"+x.settlementId.replace(/-/g,"")+attempt).slice(0,40),idempotencyKey="exchange-settlement-payment:"+x.settlementId+":"+attempt;
  const created=await sequelize.query<any>(`INSERT INTO commerce.order_exchange_settlement_payment_attempts
   (tenant_id,settlement_id,attempt_number,provider_code,reference_id,amount_minor,currency_code,idempotency_key,status)
   VALUES(:tenantId,:settlementId,:attempt,'razorpay',:referenceId,:amount,:currency,:key,'requesting') RETURNING id`,
   {replacements:{tenantId,settlementId:x.settlementId,attempt,referenceId,amount:x.amountMinor,currency:String(x.currencyCode).trim().toUpperCase(),key:idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("UPDATE commerce.order_exchange_settlements SET status='payment_pending',provider_code='razorpay',updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:x.settlementId},transaction:tx});
  return {replayed:false,settlementId:x.settlementId,attemptId:created[0].id,attempt,referenceId,idempotencyKey,
   amountMinor:x.amountMinor,currencyCode:String(x.currencyCode).trim().toUpperCase(),orderId:x.orderId,orderNumber:"EX-"+String(x.orderNumber),
   customerName:x.customerName,customerEmail:x.customerEmail,customerPhone:x.customerPhone};
 });
 if(claim.replayed)return claim;
 try{
  const returnUrl=new URL(config.returnUrl);returnUrl.searchParams.set("exchange_quote_id",quoteId);
  const link=await createRazorpayPaymentLink({keyId:config.keyId,keySecret:config.keySecret,tenantId,paymentId:claim.settlementId,
   referenceId:claim.referenceId,orderId:claim.orderId,orderNumber:claim.orderNumber,amountMinor:claim.amountMinor,currencyCode:claim.currencyCode,
   customerName:claim.customerName??"Customer",customerEmail:claim.customerEmail,customerPhone:claim.customerPhone,
   returnUrl:returnUrl.toString(),callbackUrl:config.callbackUrl,idempotencyKey:claim.idempotencyKey});
  await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE commerce.order_exchange_settlement_payment_attempts
   SET provider_session_id=:sessionId,checkout_url=:url,expires_at=:expiresAt,status='ready',updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id AND status='requesting'`,
   {replacements:{tenantId,id:claim.attemptId,sessionId:link.sessionId,url:link.checkoutUrl,expiresAt:link.expiresAt},transaction:tx}));
  return {settlementId:claim.settlementId,attemptId:claim.attemptId,providerCode:"razorpay",checkoutUrl:link.checkoutUrl,expiresAt:link.expiresAt,replayed:false};
 }catch(error:any){
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE commerce.order_exchange_settlement_payment_attempts SET status=:status,last_error=:error,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:claim.attemptId,status:error?.message==="RAZORPAY_PAYMENT_LINK_OUTCOME_UNKNOWN"?"unknown":"failed",error:String(error?.message??"PAYMENT_LINK_CREATE_FAILED").slice(0,180)},transaction:tx}));
  throw error;
 }
}
export async function confirmOrderExchangeSettlementPayment(tenantId:string,input:{settlementId:string;quoteId:string;paymentLinkId:string;providerReference:string;amountMinor:string;currencyCode:string;providerEventId:string;payloadHash:string}){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT s.id,s.quote_id AS "quoteId",s.status,s.settlement_type AS "settlementType",s.amount_minor::text AS "amountMinor",
   s.currency_code AS "currencyCode",s.provider_reference AS "providerReference",a.id AS "attemptId",a.provider_session_id AS "paymentLinkId",a.status AS "attemptStatus"
   FROM commerce.order_exchange_settlements s JOIN commerce.order_exchange_settlement_payment_attempts a
    ON a.settlement_id=s.id AND a.tenant_id=s.tenant_id AND a.provider_session_id=:paymentLinkId
   WHERE s.tenant_id=:tenantId AND s.id=:settlementId AND s.quote_id=:quoteId FOR UPDATE OF s,a`,
   {replacements:{tenantId,settlementId:input.settlementId,quoteId:input.quoteId,paymentLinkId:input.paymentLinkId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)return null;
  const s=rows[0];
  if(s.settlementType!=="customer_due"||s.amountMinor!==input.amountMinor||String(s.currencyCode).trim().toUpperCase()!==input.currencyCode.toUpperCase())fail("EXCHANGE_PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH",409);
  const prior=await sequelize.query<any>("SELECT payload_hash FROM commerce.order_exchange_settlement_payment_events WHERE tenant_id=:tenantId AND provider_event_id=:eventId",
   {replacements:{tenantId, eventId:input.providerEventId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].payload_hash!==input.payloadHash)fail("EXCHANGE_PAYMENT_EVENT_ID_COLLISION",409);return {replayed:true,status:s.status};}
  if(s.status==="settled"){if(s.providerReference!==input.providerReference)fail("EXCHANGE_PAYMENT_REFERENCE_CONFLICT",409);return {replayed:true,status:"settled"};}
  if(!["payment_pending","payment_due"].includes(s.status)||!["ready","unknown"].includes(s.attemptStatus))fail("EXCHANGE_PAYMENT_NOT_CONFIRMABLE",409);
  await sequelize.query(`INSERT INTO commerce.order_exchange_settlement_payment_events
   (tenant_id,settlement_id,provider_event_id,provider_reference,payload_hash,event_type)
   VALUES(:tenantId,:settlementId,:eventId,:reference,:hash,'payment_confirmed')`,
   {replacements:{tenantId,settlementId:s.id,eventId:input.providerEventId,reference:input.providerReference,hash:input.payloadHash},transaction:tx});
  await sequelize.query("UPDATE commerce.order_exchange_settlement_payment_attempts SET status='confirmed',provider_reference=:reference,payload_hash=:hash,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:s.attemptId,reference:input.providerReference,hash:input.payloadHash},transaction:tx});
  await sequelize.query("UPDATE commerce.order_exchange_settlements SET status='settled',provider_reference=:reference,settled_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:s.id,reference:input.providerReference},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_exchange_settlement_events(tenant_id,settlement_id,event_type,metadata)
   VALUES(:tenantId,:id,'payment_confirmed',CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,id:s.id,metadata:JSON.stringify({provider:"razorpay",paymentLinkId:input.paymentLinkId,providerReference:input.providerReference,providerEventId:input.providerEventId})},transaction:tx});
  return {replayed:false,status:"settled"};
 });
}

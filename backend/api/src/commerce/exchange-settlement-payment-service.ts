import {randomUUID} from "node:crypto";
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
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey,0))",{replacements:{lockKey:tenantId+":exchange-provider-payment:"+input.providerReference},transaction:tx});
  const reused=await sequelize.query<any>(`SELECT id,settlement_id AS "settlementId" FROM commerce.order_exchange_settlement_payment_attempts
   WHERE tenant_id=:tenantId AND provider_reference=:reference AND status='confirmed' AND id<>:attemptId LIMIT 1`,
   {replacements:{tenantId,reference:input.providerReference,attemptId:s.attemptId},type:QueryTypes.SELECT,transaction:tx});
  if(reused.length)fail("EXCHANGE_PROVIDER_PAYMENT_REFERENCE_ALREADY_CONSUMED",409);
  const confirmed=await sequelize.query<any>(`SELECT id FROM commerce.order_exchange_settlement_payment_attempts
   WHERE tenant_id=:tenantId AND settlement_id=:settlementId AND status='confirmed' AND id<>:attemptId LIMIT 1`,
   {replacements:{tenantId,settlementId:s.id,attemptId:s.attemptId},type:QueryTypes.SELECT,transaction:tx});
  if(confirmed.length)fail("EXCHANGE_SETTLEMENT_ALREADY_HAS_CONFIRMED_PAYMENT_ATTEMPT",409);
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

import {env} from "../config/env.js";
import {createAuditIntegrityP212Repository} from "../platform/audit-integrity-p212-repository.mjs";
import {lookupRazorpayPaymentLinkByReference,reconcileRazorpayPaymentLinkStatus} from "./razorpay-payment-service.js";
const exchangePaymentGovernance=createAuditIntegrityP212Repository({db:sequelize as any,queryTypes:{SELECT:QueryTypes.SELECT}});
function exchangePaymentExecutor(tenantId:string,actorId:string){return <T>(action:"provider.read"|"provider.write",operation:(context:{operationId:string})=>Promise<T>)=>exchangePaymentGovernance.executeProviderOperation({tenantId,providerCode:"razorpay",actorId,action,endpointOrigin:"https://api.razorpay.com"},operation).then(result=>result.value as T);}
export async function reconcileOrderExchangeSettlementPayment(tenantId:string,userId:string,quoteId:string,orderId:string){
 const attempt=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT s.id AS "settlementId",s.quote_id AS "quoteId",q.order_id AS "orderId",s.status AS "settlementStatus",
   a.id AS "attemptId",a.status AS "attemptStatus",a.provider_session_id AS "paymentLinkId",a.reference_id AS "referenceId",
   a.amount_minor::text AS "amountMinor",a.currency_code AS "currencyCode",a.checkout_url AS "checkoutUrl",a.expires_at AS "expiresAt"
   FROM commerce.order_exchange_settlements s JOIN commerce.order_exchange_settlement_payment_attempts a
    ON a.settlement_id=s.id AND a.tenant_id=s.tenant_id
   WHERE s.tenant_id=:tenantId AND s.quote_id=:quoteId ORDER BY a.attempt_number DESC LIMIT 1 FOR UPDATE OF s,a`,
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length||rows[0].orderId!==orderId)fail("EXCHANGE_PAYMENT_ATTEMPT_NOT_FOUND",404);
  if(rows[0].settlementStatus==="settled")return {...rows[0],done:true};
  if(!["payment_pending","payment_due"].includes(rows[0].settlementStatus)||!["unknown","requesting","ready"].includes(rows[0].attemptStatus))fail("EXCHANGE_PAYMENT_ATTEMPT_NOT_RECONCILABLE",409);
  return {...rows[0],done:false};
 });
 if(attempt.done)return {status:"settled",replayed:true};
 const execute=exchangePaymentExecutor(tenantId,userId);
 let linkId=attempt.paymentLinkId,checkoutUrl=attempt.checkoutUrl,expiresAt=attempt.expiresAt,linkStatus="pending";
 if(!linkId){
  const found=await lookupRazorpayPaymentLinkByReference({keyId:env.RAZORPAY_KEY_ID??"",keySecret:env.RAZORPAY_KEY_SECRET??"",
   tenantId,paymentId:attempt.settlementId,orderId:quoteId,referenceId:attempt.referenceId,amountMinor:attempt.amountMinor,
   currencyCode:attempt.currencyCode,execute});
  if(!found)return {status:"unknown",reason:"PROVIDER_LINK_NOT_FOUND_YET",replayed:false};
  linkId=found.paymentLinkId;checkoutUrl=found.checkoutUrl;expiresAt=found.expiresAt;linkStatus=found.status;
 }
 if(linkStatus!=="expired"){
  const result=await reconcileRazorpayPaymentLinkStatus({keyId:env.RAZORPAY_KEY_ID??"",keySecret:env.RAZORPAY_KEY_SECRET??"",
   paymentLinkId:linkId,tenantId,paymentId:attempt.settlementId,orderId:quoteId,amountMinor:attempt.amountMinor,
   currencyCode:attempt.currencyCode,execute});
  if(result.status==="captured"){
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE commerce.order_exchange_settlement_payment_attempts SET provider_session_id=:link,checkout_url=:url,expires_at=:expiry,status='ready',updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:attempt.attemptId,link:linkId,url:checkoutUrl,expiry:expiresAt},transaction:tx}));
   return confirmOrderExchangeSettlementPayment(tenantId,{settlementId:attempt.settlementId,quoteId,paymentLinkId:linkId,
    providerReference:result.providerReference!,amountMinor:attempt.amountMinor,currencyCode:attempt.currencyCode,
    providerEventId:result.providerEventId!,payloadHash:result.payloadHash!});
  }
  if(result.status==="pending"){
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE commerce.order_exchange_settlement_payment_attempts SET provider_session_id=:link,checkout_url=:url,expires_at=:expiry,status='ready',updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:attempt.attemptId,link:linkId,url:checkoutUrl,expiry:expiresAt},transaction:tx}));
   return {status:"pending",paymentLinkId:linkId,checkoutUrl,expiresAt};
  }
 }
 await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("UPDATE commerce.order_exchange_settlement_payment_attempts SET provider_session_id=:link,status='expired',updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:attempt.attemptId,link:linkId},transaction:tx});
  await sequelize.query("UPDATE commerce.order_exchange_settlements SET status='payment_due',updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='payment_pending'",
   {replacements:{tenantId,id:attempt.settlementId},transaction:tx});
 });
 return {status:"expired",paymentLinkId:linkId,replayed:false};
}

import {dispatchRazorpayRefund,reconcileRazorpayRefund} from "../billing/razorpay-refund-adapter.js";
const exchangeRefundGovernance=createAuditIntegrityP212Repository({db:sequelize as any,queryTypes:{SELECT:QueryTypes.SELECT}});
function exchangeRefundExecutor(tenantId:string,actorId:string){return <T>(action:"provider.read"|"provider.write",operation:(context:{operationId:string})=>Promise<T>)=>exchangeRefundGovernance.executeProviderOperation({tenantId,providerCode:"razorpay",actorId,action,endpointOrigin:"https://api.razorpay.com"},operation).then(result=>result.value as T);}
export async function confirmOrderExchangeSettlementRefund(tenantId:string,input:{refundId:string;providerCode:string;providerEventId:string;providerReference:string;paymentId:string;amountMinor:string;currencyCode:string;payloadHash:string;success:boolean}){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT r.id,r.settlement_id AS "settlementId",r.status,r.original_payment_reference AS "paymentId",r.amount_minor::text AS "amountMinor",r.currency_code AS "currencyCode",r.provider_refund_reference AS "providerReference"
   FROM commerce.order_exchange_settlement_refunds r WHERE r.tenant_id=:tenantId AND r.id=:refundId FOR UPDATE`,
   {replacements:{tenantId,refundId:input.refundId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)return null;const r=rows[0];
  if(input.providerCode!=="razorpay"||r.paymentId!==input.paymentId||r.amountMinor!==input.amountMinor||String(r.currencyCode).trim().toUpperCase()!==input.currencyCode.toUpperCase())fail("EXCHANGE_REFUND_IDENTITY_AMOUNT_MISMATCH",409);
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:lockKey,0))",{replacements:{lockKey:tenantId+":exchange-provider-refund:"+input.providerReference},transaction:tx});
  const reused=await sequelize.query<any>(`SELECT id FROM commerce.order_exchange_settlement_refunds
   WHERE tenant_id=:tenantId AND provider_refund_reference=:reference AND id<>:refundId LIMIT 1`,
   {replacements:{tenantId,reference:input.providerReference,refundId:r.id},type:QueryTypes.SELECT,transaction:tx});
  if(reused.length)fail("EXCHANGE_PROVIDER_REFUND_REFERENCE_ALREADY_CONSUMED",409);
  const prior=await sequelize.query<any>("SELECT payload_hash FROM commerce.order_exchange_settlement_refund_events WHERE tenant_id=:tenantId AND provider_event_id=:eventId",
   {replacements:{tenantId,eventId:input.providerEventId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].payload_hash!==input.payloadHash)fail("EXCHANGE_REFUND_EVENT_ID_COLLISION",409);return {replayed:true,status:r.status};}
  if(r.status==="confirmed"){if(r.providerReference!==input.providerReference)fail("EXCHANGE_REFUND_REFERENCE_CONFLICT",409);return {replayed:true,status:"confirmed"};}
  await sequelize.query(`INSERT INTO commerce.order_exchange_settlement_refund_events(tenant_id,refund_id,provider_event_id,provider_reference,payload_hash,event_type)
   VALUES(:tenantId,:refundId,:eventId,:reference,:hash,:eventType)`,
   {replacements:{tenantId,refundId:r.id,eventId:input.providerEventId,reference:input.providerReference,hash:input.payloadHash,eventType:input.success?"refund_confirmed":"refund_failed"},transaction:tx});
  if(input.success){
   await sequelize.query("UPDATE commerce.order_exchange_settlement_refunds SET status='confirmed',provider_refund_reference=:reference,payload_hash=:hash,confirmed_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:r.id,reference:input.providerReference,hash:input.payloadHash},transaction:tx});
   await sequelize.query("UPDATE commerce.order_exchange_settlements SET status='settled',provider_reference=:reference,settled_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:r.settlementId,reference:input.providerReference},transaction:tx});
   await sequelize.query(`INSERT INTO commerce.order_exchange_settlement_events(tenant_id,settlement_id,event_type,metadata)
    VALUES(:tenantId,:id,'refund_confirmed',CAST(:metadata AS jsonb))`,
    {replacements:{tenantId,id:r.settlementId,metadata:JSON.stringify({refundId:r.id,providerReference:input.providerReference,providerEventId:input.providerEventId})},transaction:tx});
   return {replayed:false,status:"confirmed"};
  }
  await sequelize.query("UPDATE commerce.order_exchange_settlement_refunds SET status='manual_review',provider_refund_reference=COALESCE(provider_refund_reference,:reference),payload_hash=:hash,last_error='PROVIDER_REFUND_FAILED',updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:r.id,reference:input.providerReference,hash:input.payloadHash},transaction:tx});
  await sequelize.query("UPDATE commerce.order_exchange_settlements SET status='manual_review',updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:r.settlementId},transaction:tx});
  return {replayed:false,status:"manual_review"};
 });
}
export async function dispatchOrderExchangeSettlementRefund(tenantId:string,storeId:string,actorId:string,quoteId:string){
 if(env.RAZORPAY_REFUNDS_ENABLED!=="true"||!env.RAZORPAY_KEY_ID||!env.RAZORPAY_KEY_SECRET||!env.RAZORPAY_REFUND_WEBHOOK_SECRET)fail("RAZORPAY_REFUNDS_NOT_CONFIGURED",503);
 const claim=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT s.id AS "settlementId",s.status AS "settlementStatus",s.settlement_type AS "settlementType",
   s.amount_minor::text AS "amountMinor",s.currency_code AS "currencyCode",q.order_id AS "orderId",q.store_id AS "storeId",
   p.provider_reference AS "paymentReference",p.amount_minor::text AS "paymentAmount",p.currency_code AS "paymentCurrency"
   FROM commerce.order_exchange_settlements s JOIN commerce.order_exchange_quotes q ON q.id=s.quote_id AND q.tenant_id=s.tenant_id
   JOIN commerce.orders o ON o.id=q.order_id AND o.tenant_id=q.tenant_id
   LEFT JOIN LATERAL(SELECT provider_reference,amount_minor,currency_code FROM commerce.order_payments
    WHERE tenant_id=o.tenant_id AND order_id=o.id AND status='confirmed' AND provider_code='razorpay' ORDER BY updated_at DESC,id DESC LIMIT 1) p ON true
   WHERE s.tenant_id=:tenantId AND q.store_id=:storeId AND q.id=:quoteId FOR UPDATE OF s,q`,
   {replacements:{tenantId,storeId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("ORDER_EXCHANGE_SETTLEMENT_NOT_FOUND",404);
  const x=rows[0];if(x.settlementType!=="customer_refund"||!["refund_due","refund_pending"].includes(x.settlementStatus))fail("EXCHANGE_CUSTOMER_REFUND_NOT_DUE",409);
  if(!x.paymentReference||String(x.paymentCurrency).trim().toUpperCase()!=="INR"||String(x.currencyCode).trim().toUpperCase()!=="INR"||BigInt(x.amountMinor)<100n)fail("EXCHANGE_REFUND_PAYMENT_SOURCE_NOT_SUPPORTED",409);
  if(BigInt(x.amountMinor)>BigInt(x.paymentAmount))fail("EXCHANGE_REFUND_EXCEEDS_ORIGINAL_PAYMENT",409);
  let refs=await sequelize.query<any>(`SELECT id,status,original_payment_reference AS payment,amount_minor::text AS amount,dispatch_attempts AS "dispatchAttempts" FROM commerce.order_exchange_settlement_refunds WHERE tenant_id=:tenantId AND settlement_id=:settlementId FOR UPDATE`,
   {replacements:{tenantId,settlementId:x.settlementId},type:QueryTypes.SELECT,transaction:tx});
  if(!refs.length){
   const prior=await sequelize.query<any>(`SELECT COALESCE(sum(amount_minor),0)::text AS amount FROM commerce.order_refunds WHERE tenant_id=:tenantId AND order_id=:orderId AND status IN ('pending_dispatch','submitted','outcome_unknown','confirmed')`,
    {replacements:{tenantId,orderId:x.orderId},type:QueryTypes.SELECT,transaction:tx});
   const exchangePrior=await sequelize.query<any>(`SELECT COALESCE(sum(r.amount_minor),0)::text AS amount FROM commerce.order_exchange_settlement_refunds r
    JOIN commerce.order_exchange_settlements s ON s.id=r.settlement_id AND s.tenant_id=r.tenant_id JOIN commerce.order_exchange_quotes q ON q.id=s.quote_id AND q.tenant_id=s.tenant_id
    WHERE r.tenant_id=:tenantId AND q.order_id=:orderId AND r.status IN ('pending_dispatch','submitted','outcome_unknown','confirmed')`,
    {replacements:{tenantId,orderId:x.orderId},type:QueryTypes.SELECT,transaction:tx});
   if(BigInt(prior[0].amount)+BigInt(exchangePrior[0].amount)+BigInt(x.amountMinor)>BigInt(x.paymentAmount))fail("EXCHANGE_REFUND_CUMULATIVE_AMOUNT_EXCEEDED",409);
   refs=await sequelize.query<any>(`INSERT INTO commerce.order_exchange_settlement_refunds(tenant_id,settlement_id,order_id,original_payment_reference,amount_minor,currency_code,idempotency_key,status)
    VALUES(:tenantId,:settlementId,:orderId,:payment,:amount,:currency,:key,'pending_dispatch')
    RETURNING id,status,original_payment_reference AS payment,amount_minor::text AS amount`,
    {replacements:{tenantId,settlementId:x.settlementId,orderId:x.orderId,payment:x.paymentReference,amount:x.amountMinor,currency:String(x.currencyCode).trim().toUpperCase(),key:"exchange-refund:"+x.settlementId},type:QueryTypes.SELECT,transaction:tx});
  }
  if(refs[0].status==="confirmed")return {done:true,refundId:refs[0].id,status:"confirmed"};
  if(["manual_review","failed"].includes(refs[0].status))fail("EXCHANGE_REFUND_REQUIRES_MANUAL_REVIEW",409);
  const leaseToken=randomUUID();
  const lease=await sequelize.query<any>(`INSERT INTO commerce.order_exchange_settlement_refund_dispatch_leases
   (tenant_id,settlement_id,lease_token,owner_user_id,lease_expires_at)
   VALUES(:tenantId,:settlementId,:token,:actor,now()+interval '2 minutes')
   ON CONFLICT(tenant_id,settlement_id) DO UPDATE SET lease_token=EXCLUDED.lease_token,owner_user_id=EXCLUDED.owner_user_id,
    lease_expires_at=EXCLUDED.lease_expires_at,updated_at=now()
   WHERE commerce.order_exchange_settlement_refund_dispatch_leases.lease_expires_at<=now()
   RETURNING lease_token`,{replacements:{tenantId,settlementId:x.settlementId,token:leaseToken,actor:actorId},type:QueryTypes.SELECT,transaction:tx});
  if(!lease.length)fail("EXCHANGE_REFUND_DISPATCH_ALREADY_LEASED",409);
  return {done:false,leaseToken,refundId:refs[0].id,settlementId:x.settlementId,orderId:x.orderId,storeId:x.storeId,paymentReference:refs[0].payment,amountMinor:refs[0].amount,currencyCode:String(x.currencyCode).trim().toUpperCase(),status:refs[0].status};
 });
 if(claim.done)return claim;
 try{
 const execute=exchangeRefundExecutor(tenantId,actorId);
 if(["submitted","outcome_unknown"].includes(claim.status)){
  const found=await exchangeRefundGovernance.executeProviderOperation({tenantId,providerCode:"razorpay",actorId,action:"provider.read",endpointOrigin:"https://api.razorpay.com"},
   ()=>reconcileRazorpayRefund({keyId:env.RAZORPAY_KEY_ID!,keySecret:env.RAZORPAY_KEY_SECRET!,paymentId:claim.paymentReference,tenantId,refundId:claim.refundId,amountMinor:claim.amountMinor,currencyCode:claim.currencyCode})).then(x=>x.value);
  if(found.status==="processed"||found.status==="failed")return confirmOrderExchangeSettlementRefund(tenantId,{refundId:claim.refundId,providerCode:"razorpay",
   providerEventId:"razorpay-exchange-refund-reconcile:"+claim.refundId+":"+found.providerReference,providerReference:found.providerReference!,
   paymentId:claim.paymentReference,amountMinor:claim.amountMinor,currencyCode:claim.currencyCode,payloadHash:found.payloadHash!,success:found.status==="processed"});
  if(found.status!=="not_found")return {refundId:claim.refundId,status:"outcome_unknown"};
 }
 const dispatched=await dispatchRazorpayRefund({keyId:env.RAZORPAY_KEY_ID!,keySecret:env.RAZORPAY_KEY_SECRET!,tenantId,storeId:claim.storeId,
  refundId:claim.refundId,orderId:claim.orderId,paymentId:claim.paymentReference,amountMinor:claim.amountMinor,currencyCode:claim.currencyCode,execute});
 const status=dispatched.outcome==="accepted"?"submitted":dispatched.outcome==="rejected"?"manual_review":"outcome_unknown";
 const retryLimitReached=Number(claim.dispatchAttempts)+1>=10;
 const finalStatus=status==="manual_review"||retryLimitReached?"manual_review":status;
 const finalError=retryLimitReached?"EXCHANGE_REFUND_RETRY_LIMIT_REACHED":dispatched.errorCode??null;
 await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE commerce.order_exchange_settlement_refunds SET status=:status,provider_refund_reference=:reference,
  dispatch_attempts=dispatch_attempts+1,last_attempt_at=now(),next_attempt_at=CASE WHEN :status='manual_review' THEN NULL
   ELSE now()+(LEAST(3600,30*power(2,LEAST(dispatch_attempts,7)))::int*interval '1 second') END,
  last_error=:error,updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
  {replacements:{tenantId,id:claim.refundId,status:finalStatus,reference:dispatched.providerReference,error:finalError},transaction:tx}));
 await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE commerce.order_exchange_settlements SET status=CASE WHEN :status='manual_review' THEN 'manual_review' ELSE 'refund_pending' END,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
  {replacements:{tenantId,id:claim.settlementId,status:finalStatus},transaction:tx}));
 if(["processed","failed"].includes(String(dispatched.providerStatus))&&dispatched.providerReference&&dispatched.payloadHash)
  return confirmOrderExchangeSettlementRefund(tenantId,{refundId:claim.refundId,providerCode:"razorpay",providerEventId:"razorpay-exchange-refund-response:"+claim.refundId+":"+dispatched.providerReference,
   providerReference:dispatched.providerReference,paymentId:claim.paymentReference,amountMinor:claim.amountMinor,currencyCode:claim.currencyCode,payloadHash:dispatched.payloadHash,success:dispatched.providerStatus==="processed"});
 return {refundId:claim.refundId,status};
 }finally{
  await withTenantTransaction(tenantId,tx=>sequelize.query(`DELETE FROM commerce.order_exchange_settlement_refund_dispatch_leases
   WHERE tenant_id=:tenantId AND settlement_id=:settlementId AND lease_token=:token`,
   {replacements:{tenantId,settlementId:claim.settlementId,token:claim.leaseToken},transaction:tx}));
 }
}

export async function reopenOrderExchangeSettlementRefundAfterReview(tenantId:string,actorId:string,quoteId:string,note:string){
 if(note.trim().length<8)fail("EXCHANGE_REFUND_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT s.id AS "settlementId",s.status AS "settlementStatus",r.id AS "refundId",r.status AS "refundStatus",r.dispatch_attempts AS "dispatchAttempts"
   FROM commerce.order_exchange_settlements s JOIN commerce.order_exchange_quotes q ON q.id=s.quote_id AND q.tenant_id=s.tenant_id
   JOIN commerce.order_exchange_settlement_refunds r ON r.tenant_id=s.tenant_id AND r.settlement_id=s.id
   WHERE s.tenant_id=:tenantId AND q.id=:quoteId AND s.settlement_type='customer_refund' FOR UPDATE OF s,r`,
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("EXCHANGE_REFUND_NOT_FOUND",404);
  const x=rows[0];
  if(x.settlementStatus!=="manual_review"||x.refundStatus!=="manual_review")fail("EXCHANGE_REFUND_NOT_IN_MANUAL_REVIEW",409);
  const latest=await sequelize.query<any>(`SELECT q.id,d.decision FROM commerce.order_exchange_settlement_refund_review_requests q
   LEFT JOIN commerce.order_exchange_settlement_refund_review_decisions d ON d.request_id=q.id AND d.tenant_id=q.tenant_id
   WHERE q.tenant_id=:tenantId AND q.refund_id=:refundId ORDER BY q.created_at DESC,q.id DESC LIMIT 1`,
   {replacements:{tenantId,refundId:x.refundId},type:QueryTypes.SELECT,transaction:tx});
  if(latest.length&&(!latest[0].decision||latest[0].decision==="approved"))fail("EXCHANGE_REFUND_REOPEN_REQUEST_ALREADY_PENDING_OR_APPROVED",409);
  const request=await sequelize.query<any>(`INSERT INTO commerce.order_exchange_settlement_refund_review_requests
   (tenant_id,refund_id,quote_id,note,prior_dispatch_attempts,requested_by)
   VALUES(:tenantId,:refundId,:quoteId,:note,:attempts,:actor) RETURNING id`,
   {replacements:{tenantId,refundId:x.refundId,quoteId,note:note.trim(),attempts:x.dispatchAttempts,actor:actorId},type:QueryTypes.SELECT,transaction:tx});
  return {quoteId,refundId:x.refundId,requestId:request[0].id,status:"pending_review",priorDispatchAttempts:x.dispatchAttempts};
 });
}

export async function listExchangeSettlementRefundReopenRequests(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT q.id AS "requestId",q.quote_id AS "quoteId",q.refund_id AS "refundId",
  q.note,q.prior_dispatch_attempts AS "priorDispatchAttempts",q.requested_by AS "requestedBy",q.created_at AS "requestedAt",
  r.dispatch_attempts AS "currentDispatchAttempts",r.status AS "refundStatus",s.status AS "settlementStatus"
  FROM commerce.order_exchange_settlement_refund_review_requests q
  JOIN commerce.order_exchange_settlement_refunds r ON r.id=q.refund_id AND r.tenant_id=q.tenant_id
  JOIN commerce.order_exchange_settlements s ON s.quote_id=q.quote_id AND s.tenant_id=q.tenant_id
  LEFT JOIN commerce.order_exchange_settlement_refund_review_decisions d ON d.request_id=q.id AND d.tenant_id=q.tenant_id
  WHERE q.tenant_id=:tenantId AND d.id IS NULL
  ORDER BY q.created_at,q.id LIMIT 100`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}

export async function reviewExchangeSettlementRefundReopenRequest(tenantId:string,reviewerId:string,requestId:string,input:{decision:"approved"|"rejected";note:string}){
 if(input.note.trim().length<8)fail("EXCHANGE_REFUND_REVIEW_DECISION_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT q.id,q.refund_id,q.quote_id,q.requested_by,q.prior_dispatch_attempts,
   r.dispatch_attempts,r.status AS refund_status,s.id AS settlement_id,s.status AS settlement_status
   FROM commerce.order_exchange_settlement_refund_review_requests q
   JOIN commerce.order_exchange_settlement_refunds r ON r.id=q.refund_id AND r.tenant_id=q.tenant_id
   JOIN commerce.order_exchange_settlements s ON s.quote_id=q.quote_id AND s.tenant_id=q.tenant_id
   WHERE q.tenant_id=:tenantId AND q.id=:requestId FOR UPDATE OF q,r,s`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("EXCHANGE_REFUND_REOPEN_REQUEST_NOT_FOUND",404);
  const q=rows[0];
  if(q.requested_by===reviewerId)fail("EXCHANGE_REFUND_REOPEN_SELF_APPROVAL_FORBIDDEN",403);
  const prior=await sequelize.query<any>("SELECT id FROM commerce.order_exchange_settlement_refund_review_decisions WHERE tenant_id=:tenantId AND request_id=:requestId",{replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length)fail("EXCHANGE_REFUND_REOPEN_REQUEST_ALREADY_REVIEWED",409);
  if(q.refund_status!=="manual_review"||q.settlement_status!=="manual_review"||Number(q.dispatch_attempts)!==Number(q.prior_dispatch_attempts))
   fail("EXCHANGE_REFUND_REOPEN_SOURCE_CHANGED_SINCE_REQUEST",409);
  await sequelize.query(`INSERT INTO commerce.order_exchange_settlement_refund_review_decisions
   (tenant_id,request_id,decision,note,reviewed_by) VALUES(:tenantId,:requestId,:decision,:note,:reviewer)`,
   {replacements:{tenantId,requestId,decision:input.decision,note:input.note.trim(),reviewer:reviewerId},transaction:tx});
  if(input.decision==="approved"){
   await sequelize.query(`INSERT INTO commerce.order_exchange_settlement_refund_review_events
    (tenant_id,refund_id,action,note,prior_dispatch_attempts,actor_user_id)
    VALUES(:tenantId,:refundId,'reopen_for_reconciliation',:note,:attempts,:actor)`,
    {replacements:{tenantId,refundId:q.refund_id,note:input.note.trim(),attempts:q.dispatch_attempts,actor:reviewerId},transaction:tx});
   await sequelize.query(`UPDATE commerce.order_exchange_settlement_refunds SET status='outcome_unknown',dispatch_attempts=0,
    next_attempt_at=now(),last_error=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:refundId AND status='manual_review'`,
    {replacements:{tenantId,refundId:q.refund_id},transaction:tx});
   await sequelize.query(`UPDATE commerce.order_exchange_settlements SET status='refund_pending',updated_at=now()
    WHERE tenant_id=:tenantId AND id=:settlementId AND status='manual_review'`,
    {replacements:{tenantId,settlementId:q.settlement_id},transaction:tx});
  }
  return {requestId,decision:input.decision,status:input.decision==="approved"?"outcome_unknown":"manual_review",reconciliationRequired:input.decision==="approved"};
 });
}

export async function listExchangeSettlementRefundReopenHistory(tenantId:string,quoteId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const quote=await sequelize.query<any>("SELECT id FROM commerce.order_exchange_quotes WHERE tenant_id=:tenantId AND id=:quoteId",{replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!quote.length)fail("ORDER_EXCHANGE_QUOTE_NOT_FOUND",404);
  const events=await sequelize.query<any>(`SELECT q.id AS "requestId",q.note AS "requestNote",q.requested_by AS "requestedBy",q.created_at AS "requestedAt",
   q.prior_dispatch_attempts AS "priorDispatchAttempts",d.decision,d.note AS "decisionNote",d.reviewed_by AS "reviewedBy",d.reviewed_at AS "reviewedAt"
   FROM commerce.order_exchange_settlement_refund_review_requests q
   LEFT JOIN commerce.order_exchange_settlement_refund_review_decisions d ON d.request_id=q.id AND d.tenant_id=q.tenant_id
   WHERE q.tenant_id=:tenantId AND q.quote_id=:quoteId
   ORDER BY q.created_at DESC,q.id DESC LIMIT 10`,
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  return {quoteId,items:events.reverse(),limit:10};
 });
}

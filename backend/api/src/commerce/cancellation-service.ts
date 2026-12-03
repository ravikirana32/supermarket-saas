import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {cancelDeliveryInTransaction} from "../delivery/service.js";
import {reverseLoyaltyRedemptionInTransaction,reverseLoyaltyRedemptionForConfirmedRefundInTransaction,reverseLoyaltyCampaignAwardsForConfirmedRefundInTransaction,reverseLoyaltyReferralRewardsForConfirmedRefundInTransaction} from "../loyalty/service.js";
import {enqueueFinancePostingInTransaction} from "../finance/service.js";
import {releaseOrderReservations,queueCustomerOrderNotificationInTransaction} from "./service.js";
import {parseRefundProviderAdapterConfig,dispatchProviderRefund} from "../billing/refund-provider-adapter.js";
import {createProviderOperationExecutor} from "../platform/provider-operation-governance-p214.mjs";

const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode})};
const fingerprint=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");

export async function createOrderCancellationRequest(tenantId:string,userId:string,orderId:string,input:{idempotencyKey:string;reason:string},storeId?:string){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))fail("INVALID_CANCELLATION_IDEMPOTENCY_KEY",400);
 const reason=input.reason.trim();if(reason.length<5)fail("CANCELLATION_REASON_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`
   SELECT o.id,o.store_id AS "storeId",o.customer_id AS "customerId",o.status,o.payment_status AS "paymentStatus",
    o.payment_method AS "paymentMethod",o.order_number AS "orderNumber",o.total_minor AS "totalMinor",
    o.currency_code AS "currencyCode",c.user_id AS "userId"
   FROM commerce.orders o JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   WHERE o.tenant_id=:tenantId AND o.id=:orderId AND c.user_id=:userId
    AND (:storeId IS NULL OR o.store_id=:storeId) FOR UPDATE OF o`,
   {replacements:{tenantId,orderId,userId,storeId:storeId??null},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("ORDER_NOT_FOUND",404);
  const order=rows[0];
  if(["cancelled","payment_failed"].includes(order.status))fail("ORDER_NOT_ELIGIBLE_FOR_CANCELLATION_REQUEST");
  const requestType=order.status==="completed"?"return":"cancellation";
  if(requestType==="cancellation"&&!["confirmed","processing","ready_for_pickup","out_for_delivery"].includes(order.status))
   fail("ORDER_NOT_ELIGIBLE_FOR_CANCELLATION_REQUEST");
  const requestFingerprint=fingerprint({orderId,requestType,reason});
  const inserted=await sequelize.query<any>(`
   INSERT INTO commerce.order_cancellation_requests
    (tenant_id,order_id,customer_id,store_id,request_type,reason,status,idempotency_key,request_fingerprint)
   VALUES(:tenantId,:orderId,:customerId,:storeId,:requestType,:reason,'requested',:key,:fingerprint)
   ON CONFLICT(tenant_id,order_id,idempotency_key) DO NOTHING
   RETURNING id,request_type AS "requestType",status,created_at AS "createdAt"`,
   {replacements:{tenantId,orderId,customerId:order.customerId,storeId:order.storeId,requestType,reason,key:input.idempotencyKey,fingerprint:requestFingerprint},type:QueryTypes.SELECT,transaction:tx});
  if(!inserted.length){
   const prior=await sequelize.query<any>(`SELECT id,request_type AS "requestType",status,created_at AS "createdAt",request_fingerprint
    FROM commerce.order_cancellation_requests WHERE tenant_id=:tenantId AND order_id=:orderId AND idempotency_key=:key`,
    {replacements:{tenantId,orderId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
   if(!prior.length||prior[0].request_fingerprint!==requestFingerprint)fail("CANCELLATION_IDEMPOTENCY_CONFLICT");
   return {...prior[0],replayed:true};
  }
  await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,from_status,to_status,actor_user_id,metadata)
   VALUES(:tenantId,:orderId,:eventType,:status,:status,:userId,:metadata)`,
   {replacements:{tenantId,orderId,eventType:requestType==="return"?"return_requested":"cancellation_requested",status:order.status,userId,
    metadata:JSON.stringify({requestId:inserted[0].id,reason})},transaction:tx});
  return {...inserted[0],replayed:false};
 });
}

export async function listCustomerCancellationRequests(tenantId:string,userId:string,orderId:string,storeId?:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
  SELECT r.id,r.request_type AS "requestType",r.reason,r.status,r.resolution_note AS "resolutionNote",
   r.created_at AS "createdAt",r.reviewed_at AS "reviewedAt",r.refund_id AS "refundId",
   f.status AS "refundStatus",f.amount_minor::text AS "refundAmountMinor",f.method AS "refundMethod"
  FROM commerce.order_cancellation_requests r
  LEFT JOIN commerce.order_refunds f ON f.tenant_id=r.tenant_id AND f.id=r.refund_id
  JOIN commerce.orders o ON o.id=r.order_id AND o.tenant_id=r.tenant_id
  JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
  WHERE r.tenant_id=:tenantId AND r.order_id=:orderId AND c.user_id=:userId
   AND (:storeId IS NULL OR o.store_id=:storeId)
  ORDER BY r.created_at DESC LIMIT 20`,
  {replacements:{tenantId,orderId,userId,storeId:storeId??null},type:QueryTypes.SELECT,transaction:tx}));
}

export async function listStoreCancellationRequests(tenantId:string,storeId:string,status?:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
  SELECT r.id,r.order_id AS "orderId",o.order_number AS "orderNumber",r.request_type AS "requestType",
   r.reason,r.status,r.created_at AS "createdAt",r.reviewed_at AS "reviewedAt",
   c.display_name AS "customerName",c.phone AS "customerPhone",o.payment_status AS "paymentStatus",
   o.payment_method AS "paymentMethod",o.total_minor::text AS "totalMinor",o.currency_code AS "currencyCode",
   f.id AS "refundId",f.status AS "refundStatus",f.amount_minor::text AS "refundAmountMinor",f.method AS "refundMethod"
  FROM commerce.order_cancellation_requests r
  JOIN commerce.orders o ON o.id=r.order_id AND o.tenant_id=r.tenant_id
  JOIN commerce.customers c ON c.id=r.customer_id AND c.tenant_id=r.tenant_id
  LEFT JOIN commerce.order_refunds f ON f.tenant_id=r.tenant_id AND f.id=r.refund_id
  WHERE r.tenant_id=:tenantId AND r.store_id=:storeId AND (:status IS NULL OR r.status=:status)
  ORDER BY r.created_at ASC LIMIT 200`,
  {replacements:{tenantId,storeId,status:status??null},type:QueryTypes.SELECT,transaction:tx}));
}

async function markCommerceRefundManualReview(tenantId:string,refundId:string,code:string){
 await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("UPDATE commerce.order_refunds SET status='manual_review',last_dispatch_error=:code,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:refundId,code},transaction:tx});
  await sequelize.query("UPDATE commerce.order_cancellation_requests SET status='manual_refund_review',updated_at=now() WHERE tenant_id=:tenantId AND refund_id=:id",
   {replacements:{tenantId,id:refundId},transaction:tx});
 });
}
async function dispatchCommerceRefund(tenantId:string,refund:any,actorId:string){
 let config:ReturnType<typeof parseRefundProviderAdapterConfig>;
 try{config=parseRefundProviderAdapterConfig(process.env.REFUND_PROVIDER_ADAPTERS_JSON);}
 catch{await markCommerceRefundManualReview(tenantId,refund.id,"INVALID_REFUND_PROVIDER_CONFIG");return {status:"manual_review",refundId:refund.id};}
 const adapter=config[refund.providerCode];
 if(!adapter||!adapter.capabilityProfile?.supportsDispatch){
  await markCommerceRefundManualReview(tenantId,refund.id,"REFUND_PROVIDER_NOT_CONFIGURED");
  return {status:"manual_review",refundId:refund.id};
 }
 try{
  const execute=createProviderOperationExecutor({tenantId,providerCode:refund.providerCode,actorId,endpoint:adapter.endpoint});
  const result=await dispatchProviderRefund(adapter,{refundIntentId:refund.id,providerCode:refund.providerCode,
   amountMinor:String(refund.amountMinor),currencyCode:String(refund.currencyCode).trim().toUpperCase(),
   originalProviderReference:refund.originalProviderReference??null,
   idempotencyKey:"commerce-order-refund:"+refund.id},execute);
  const status=result.outcome==="accepted"?"submitted":result.outcome==="rejected"?"failed":"outcome_unknown";
  await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE commerce.order_refunds SET status=:status,
   dispatch_attempts=dispatch_attempts+1,last_dispatch_status_code=:httpStatus,
   provider_refund_reference=COALESCE(:providerReference,provider_refund_reference),
   last_dispatch_error=CASE WHEN :status='failed' THEN 'PROVIDER_REJECTED' WHEN :status='outcome_unknown' THEN 'PROVIDER_OUTCOME_UNKNOWN' ELSE NULL END,
   updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:refund.id,status,httpStatus:result.statusCode,providerReference:result.providerReference},transaction:tx}));
  if(status==="failed")await markCommerceRefundManualReview(tenantId,refund.id,"PROVIDER_REJECTED");
  return {status,refundId:refund.id,providerReference:result.providerReference};
 }catch(error){
  await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE commerce.order_refunds SET status='outcome_unknown',
   dispatch_attempts=dispatch_attempts+1,last_dispatch_error='PROVIDER_DISPATCH_EXCEPTION',updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:refund.id},transaction:tx}));
  return {status:"outcome_unknown",refundId:refund.id};
 }
}

export async function reviewOrderCancellationRequest(tenantId:string,storeId:string,actorId:string,requestId:string,decision:"approve"|"reject",note:string,refundAmountMinor?:string){
 if(note.trim().length<5)fail("CANCELLATION_REVIEW_NOTE_REQUIRED",400);
 const result=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`
   SELECT r.*,o.status AS order_status,o.payment_status,o.payment_method,o.customer_id,o.order_number,
    o.total_minor::text AS total_minor,o.currency_code,o.store_id,p.id AS payment_id,p.status AS provider_payment_status,
    p.provider_code,p.provider_reference
   FROM commerce.order_cancellation_requests r
   JOIN commerce.orders o ON o.id=r.order_id AND o.tenant_id=r.tenant_id
   LEFT JOIN commerce.order_payments p ON p.order_id=o.id AND p.tenant_id=o.tenant_id AND p.status='confirmed'
   WHERE r.tenant_id=:tenantId AND r.store_id=:storeId AND r.id=:requestId
   FOR UPDATE OF r,o`,
   {replacements:{tenantId,storeId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("CANCELLATION_REQUEST_NOT_FOUND",404);
  const request=rows[0];
  if(request.status!=="requested")fail("CANCELLATION_REQUEST_ALREADY_REVIEWED");
  if(decision==="reject"){
   await sequelize.query(`UPDATE commerce.order_cancellation_requests SET status='rejected',reviewed_by=:actor,
    reviewed_at=now(),resolution_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
    {replacements:{tenantId,actor:actorId,note:note.trim(),id:requestId},transaction:tx});
   await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,from_status,to_status,actor_user_id,metadata)
    VALUES(:tenantId,:orderId,'cancellation_request_rejected',:status,:status,:actor,:metadata)`,
    {replacements:{tenantId,orderId:request.order_id,status:request.order_status,actor:actorId,metadata:JSON.stringify({requestId,note:note.trim()})},transaction:tx});
   return {decision,requestId,status:"rejected"};
  }
  if(request.request_type==="cancellation"&&!["confirmed","processing","ready_for_pickup"].includes(request.order_status))
   fail("ORDER_ALREADY_IN_FULFILMENT_OR_COMPLETED");
  if(request.request_type==="return"&&request.order_status!=="completed")fail("RETURN_REQUEST_REQUIRES_COMPLETED_ORDER");
  let refund:any=null,requestStatus="approved";
  if(request.payment_status==="paid"){
   const requestedRefund=BigInt(refundAmountMinor??String(request.total_minor)),orderTotal=BigInt(request.total_minor);
   if(requestedRefund<=0n||requestedRefund>orderTotal)fail("ORDER_REFUND_AMOUNT_OUT_OF_RANGE",400);
   if(request.request_type==="cancellation"&&requestedRefund!==orderTotal)fail("CANCELLATION_REQUIRES_FULL_REFUND");
   const priorRefunds=await sequelize.query<any>(`SELECT COALESCE(SUM(amount_minor),0)::text AS reserved_minor FROM commerce.order_refunds WHERE tenant_id=:tenantId AND order_id=:orderId AND status IN ('pending_dispatch','submitted','outcome_unknown','manual_review','confirmed')`,{replacements:{tenantId,orderId:request.order_id},type:QueryTypes.SELECT,transaction:tx});
   if(BigInt(priorRefunds[0]?.reserved_minor??"0")+requestedRefund>orderTotal)fail("ORDER_REFUND_EXCEEDS_REMAINING_PAID_AMOUNT",409);
   const providerPayment=request.payment_method==="online"&&request.payment_id&&request.provider_payment_status==="confirmed";
   const refundStatus=providerPayment?"pending_dispatch":"manual_review";
   const method=providerPayment?"provider":"manual";
   const inserted=await sequelize.query<any>(`INSERT INTO commerce.order_refunds
    (tenant_id,order_id,cancellation_request_id,payment_id,method,provider_code,original_provider_reference,
     amount_minor,currency_code,status,idempotency_key,requested_by)
    VALUES(:tenantId,:orderId,:requestId,:paymentId,:method,:providerCode,:providerReference,
     :amount,:currency,:status,:key,:actor)
    ON CONFLICT(tenant_id,idempotency_key) DO NOTHING
    RETURNING id,amount_minor::text AS "amountMinor",currency_code AS "currencyCode",provider_code AS "providerCode",
     original_provider_reference AS "originalProviderReference",status`,
    {replacements:{tenantId,orderId:request.order_id,requestId,paymentId:providerPayment?request.payment_id:null,
     method,providerCode:providerPayment?request.provider_code:null,providerReference:providerPayment?request.provider_reference:null,
     amount:requestedRefund.toString(),currency:String(request.currency_code).trim(),status:refundStatus,
     key:"commerce-order-refund:"+requestId,actor},type:QueryTypes.SELECT,transaction:tx});
   refund=inserted[0];
   if(!refund)fail("ORDER_REFUND_ALREADY_CREATED");
   requestStatus=providerPayment?"refund_pending":"manual_refund_review";
   await sequelize.query(`UPDATE commerce.order_cancellation_requests SET refund_id=:refundId,status=:status,
    reviewed_by=:actor,reviewed_at=now(),resolution_note=:note,updated_at=now()
    WHERE tenant_id=:tenantId AND id=:id`,
    {replacements:{tenantId,refundId:refund.id,status:requestStatus,actor,note:note.trim(),id:requestId},transaction:tx});
  }else{
   if(request.request_type==="cancellation"){
    await releaseOrderReservations(tenantId,tx,request.order_id);
    await cancelDeliveryInTransaction(tx,tenantId,request.order_id,actorId);
    await sequelize.query(`UPDATE commerce.orders SET status='cancelled',
     payment_status=CASE WHEN payment_method='online' THEN 'failed' ELSE payment_status END,updated_at=now()
     WHERE tenant_id=:tenantId AND id=:orderId`,
     {replacements:{tenantId,orderId:request.order_id},transaction:tx});
    await reverseLoyaltyRedemptionInTransaction(tx,tenantId,request.order_id,"Approved unpaid order cancellation");
    await sequelize.query(`UPDATE commerce.order_payments SET status='failed',session_request_started_at=NULL,
     session_retry_after=NULL,session_last_error_code='ORDER_CANCELLED',updated_at=now()
     WHERE tenant_id=:tenantId AND order_id=:orderId AND status='pending'`,
     {replacements:{tenantId,orderId:request.order_id},transaction:tx});
   }
   await sequelize.query(`UPDATE commerce.order_cancellation_requests SET status='approved',
    reviewed_by=:actor,reviewed_at=now(),resolution_note=:note,updated_at=now()
    WHERE tenant_id=:tenantId AND id=:id`,
    {replacements:{tenantId,actor,note:note.trim(),id:requestId},transaction:tx});
  }
  if(request.request_type==="cancellation"&&request.payment_status==="paid"){
   await releaseOrderReservations(tenantId,tx,request.order_id);
   await cancelDeliveryInTransaction(tx,tenantId,request.order_id,actorId);
   await sequelize.query(`UPDATE commerce.orders SET status='cancelled',updated_at=now()
    WHERE tenant_id=:tenantId AND id=:orderId AND status<>'completed'`,
    {replacements:{tenantId,orderId:request.order_id},transaction:tx});
  }
  await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,from_status,to_status,actor_user_id,metadata)
   VALUES(:tenantId,:orderId,:eventType,:fromStatus,:toStatus,:actor,:metadata)`,
   {replacements:{tenantId,orderId:request.order_id,eventType:request.request_type==="return"?"return_approved":"cancellation_request_approved",
    fromStatus:request.order_status,toStatus:request.request_type==="return"?request.order_status:"cancelled",actor:actorId,
    metadata:JSON.stringify({requestId,refundId:refund?.id??null,requestStatus})},transaction:tx});
  return {decision,requestId,status:requestStatus,refund};
 });
 if(result.refund?.method==="provider")return {...result,refundDispatch:await dispatchCommerceRefund(tenantId,result.refund,actorId)};
 return result;
}

export async function confirmCommerceOrderRefund(tenantId:string,input:{refundId:string;providerCode:string;providerEventId:string;
 providerReference:string;amountMinor:string;currencyCode:string;payloadHash:string;success:boolean;}){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT f.*,o.order_number,o.status AS order_status,o.customer_id,c.user_id AS customer_user_id,
   o.total_minor::text AS order_total_minor,o.store_id,o.currency_code AS order_currency
   FROM commerce.order_refunds f JOIN commerce.orders o ON o.id=f.order_id AND o.tenant_id=f.tenant_id
   JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   WHERE f.tenant_id=:tenantId AND f.id=:refundId FOR UPDATE OF f,o`,
   {replacements:{tenantId,refundId:input.refundId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("ORDER_REFUND_NOT_FOUND",404);
  const refund=rows[0];
  if(refund.method!=="provider"||refund.provider_code!==input.providerCode)fail("ORDER_REFUND_PROVIDER_MISMATCH");
  if(String(refund.amount_minor)!==input.amountMinor||String(refund.currency_code).trim()!==input.currencyCode.toUpperCase())
   fail("ORDER_REFUND_AMOUNT_OR_CURRENCY_MISMATCH");
  if(refund.status==="confirmed")return {replayed:true,status:"confirmed",orderId:refund.order_id};
  const inserted=await sequelize.query<any>(`INSERT INTO commerce.order_refund_events
   (tenant_id,refund_id,provider_code,provider_event_id,provider_reference,event_type,payload_hash)
   VALUES(:tenantId,:refundId,:provider,:eventId,:reference,:eventType,:hash)
   ON CONFLICT(tenant_id,provider_code,provider_event_id) DO NOTHING RETURNING id`,
   {replacements:{tenantId,refundId:input.refundId,provider:input.providerCode,eventId:input.providerEventId,
    reference:input.providerReference,eventType:input.success?"refund_confirmed":"refund_failed",hash:input.payloadHash},
    type:QueryTypes.SELECT,transaction:tx});
  if(!inserted.length){
   const prior=await sequelize.query<any>(`SELECT refund_id,payload_hash,event_type FROM commerce.order_refund_events
    WHERE tenant_id=:tenantId AND provider_code=:provider AND provider_event_id=:eventId`,
    {replacements:{tenantId,provider:input.providerCode,eventId:input.providerEventId},type:QueryTypes.SELECT,transaction:tx});
   if(prior.length&&prior[0].refund_id===input.refundId&&prior[0].payload_hash===input.payloadHash&&
    prior[0].event_type===(input.success?"refund_confirmed":"refund_failed"))
    return {replayed:true,status:refund.status,orderId:refund.order_id};
   fail("ORDER_REFUND_EVENT_IDEMPOTENCY_CONFLICT");
  }
  const status=input.success?"confirmed":"failed";
  await sequelize.query(`UPDATE commerce.order_refunds SET status=:status,provider_refund_reference=:reference,
   confirmed_at=CASE WHEN :success THEN now() ELSE confirmed_at END,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:refundId`,
   {replacements:{tenantId,refundId:input.refundId,status,reference:input.providerReference,success:input.success},transaction:tx});
  await sequelize.query(`UPDATE commerce.order_cancellation_requests SET status=:requestStatus,updated_at=now()
   WHERE tenant_id=:tenantId AND refund_id=:refundId`,
   {replacements:{tenantId,refundId:input.refundId,requestStatus:input.success?"refunded":"manual_refund_review"},transaction:tx});
  if(input.success){
   const confirmedTotals=await sequelize.query<any>(`SELECT COALESCE(SUM(amount_minor),0)::text AS confirmed_minor FROM commerce.order_refunds WHERE tenant_id=:tenantId AND order_id=:orderId AND status='confirmed'`,{replacements:{tenantId,orderId:refund.order_id},type:QueryTypes.SELECT,transaction:tx});
   const fullyRefunded=BigInt(confirmedTotals[0]?.confirmed_minor??"0")>=BigInt(refund.order_total_minor);
   if(fullyRefunded&&refund.payment_id)await sequelize.query(`UPDATE commerce.order_payments SET status='refunded',updated_at=now() WHERE tenant_id=:tenantId AND id=:paymentId AND status='confirmed'`,{replacements:{tenantId,paymentId:refund.payment_id},transaction:tx});
   if(fullyRefunded)await sequelize.query(`UPDATE commerce.orders SET payment_status='refunded',updated_at=now() WHERE tenant_id=:tenantId AND id=:orderId`,{replacements:{tenantId,orderId:refund.order_id},transaction:tx});
   const loyaltyReversal=await reverseLoyaltyRedemptionForConfirmedRefundInTransaction(tx,tenantId,refund.order_id,input.refundId,String(refund.order_total_minor),"Confirmed provider refund");
   const campaignClawback=await reverseLoyaltyCampaignAwardsForConfirmedRefundInTransaction(tx,tenantId,
    refund.store_id,"commerce_order",refund.order_id,"commerce_order_refund",input.refundId,
    String(refund.order_total_minor),String(confirmedTotals[0]?.confirmed_minor??"0"));
   const referralClawback=await reverseLoyaltyReferralRewardsForConfirmedRefundInTransaction(tx,tenantId,refund.order_id,input.refundId,String(refund.order_total_minor),String(confirmedTotals[0]?.confirmed_minor??"0"));
   await enqueueFinancePostingInTransaction(tx,tenantId,"commerce_refund",input.refundId,refund.store_id);
   await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,from_status,to_status,metadata) VALUES(:tenantId,:orderId,'order_refund_confirmed',:status,:status,:metadata)`,{replacements:{tenantId,orderId:refund.order_id,status:refund.order_status,metadata:JSON.stringify({refundId:input.refundId,providerCode:input.providerCode,fullyRefunded,confirmedRefundMinor:confirmedTotals[0]?.confirmed_minor,loyaltyPointsRestored:loyaltyReversal.points,campaignPointsReversed:campaignClawback.pointsReversed,campaignPointsRecovered:campaignClawback.pointsRecovered,campaignClawbackDebt:campaignClawback.pointsDebtCreated,referralPointsReversed:referralClawback.pointsReversed,referralPointsRecovered:referralClawback.pointsRecovered,referralClawbackDebt:referralClawback.pointsDebtCreated})},transaction:tx});
   await queueCustomerOrderNotificationInTransaction(tx,tenantId,{userId:refund.customer_user_id,customerId:refund.customer_id,orderId:refund.order_id,orderNumber:refund.order_number,status:fullyRefunded?"refunded":"partially_refunded",totalMinor:String(refund.amount_minor),currencyCode:String(refund.currency_code).trim(),eventCode:fullyRefunded?"order-refunded":"order-partially-refunded"});
  }
  return {replayed:false,status,orderId:refund.order_id};
 });
}

export async function confirmManualCommerceOrderRefund(tenantId:string,storeId:string,actorId:string,refundId:string,input:{
 amountMinor:string;reference:string;note:string;
}){
 if(input.note.trim().length<5||input.reference.trim().length<3)fail("MANUAL_REFUND_EVIDENCE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT f.*,o.order_number,o.status AS order_status,o.customer_id,c.user_id AS customer_user_id,o.total_minor::text AS order_total_minor,o.store_id
   FROM commerce.order_refunds f JOIN commerce.orders o ON o.id=f.order_id AND o.tenant_id=f.tenant_id
   JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   WHERE f.tenant_id=:tenantId AND f.id=:refundId AND o.store_id=:storeId FOR UPDATE OF f,o`,
   {replacements:{tenantId,refundId,storeId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("ORDER_REFUND_NOT_FOUND",404);
  const refund=rows[0];
  if(!["manual","provider"].includes(refund.method)||!["manual_review","failed"].includes(refund.status))fail("MANUAL_REFUND_NOT_PENDING");
  if(String(refund.amount_minor)!==input.amountMinor)fail("MANUAL_REFUND_AMOUNT_MISMATCH");
  await sequelize.query(`UPDATE commerce.order_refunds SET method='manual',provider_code=NULL,status='confirmed',provider_refund_reference=:reference,
   confirmed_at=now(),last_dispatch_error=NULL,updated_at=now() WHERE tenant_id=:tenantId AND id=:refundId`,
   {replacements:{tenantId,refundId,reference:input.reference.trim()},transaction:tx});
  const confirmedTotals=await sequelize.query<any>(`SELECT COALESCE(SUM(amount_minor),0)::text AS confirmed_minor FROM commerce.order_refunds WHERE tenant_id=:tenantId AND order_id=:orderId AND status='confirmed'`,{replacements:{tenantId,orderId:refund.order_id},type:QueryTypes.SELECT,transaction:tx});
  const fullyRefunded=BigInt(confirmedTotals[0]?.confirmed_minor??"0")>=BigInt(refund.order_total_minor);
  if(fullyRefunded)await sequelize.query(`UPDATE commerce.orders SET payment_status='refunded',updated_at=now() WHERE tenant_id=:tenantId AND id=:orderId`,{replacements:{tenantId,orderId:refund.order_id},transaction:tx});
  const loyaltyReversal=await reverseLoyaltyRedemptionForConfirmedRefundInTransaction(tx,tenantId,refund.order_id,refundId,String(refund.order_total_minor),"Confirmed manual refund");
  const campaignClawback=await reverseLoyaltyCampaignAwardsForConfirmedRefundInTransaction(tx,tenantId,
   refund.store_id,"commerce_order",refund.order_id,"commerce_order_refund",refundId,
   String(refund.order_total_minor),String(confirmedTotals[0]?.confirmed_minor??"0"));
  const referralClawback=await reverseLoyaltyReferralRewardsForConfirmedRefundInTransaction(tx,tenantId,refund.order_id,refundId,String(refund.order_total_minor),String(confirmedTotals[0]?.confirmed_minor??"0"));
  await enqueueFinancePostingInTransaction(tx,tenantId,"commerce_refund",refundId,refund.store_id);
  if(fullyRefunded&&refund.payment_id)await sequelize.query(`UPDATE commerce.order_payments SET status='refunded',updated_at=now()
   WHERE tenant_id=:tenantId AND id=:paymentId AND status='confirmed'`,
   {replacements:{tenantId,paymentId:refund.payment_id},transaction:tx});
  await sequelize.query(`UPDATE commerce.order_cancellation_requests SET status='refunded',
   resolution_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND refund_id=:refundId`,
   {replacements:{tenantId,refundId,note:input.note.trim()},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,from_status,to_status,actor_user_id,metadata)
   VALUES(:tenantId,:orderId,'manual_order_refund_confirmed',:status,:status,:actor,:metadata)`,
   {replacements:{tenantId,orderId:refund.order_id,status:refund.order_status,actor:actorId,metadata:JSON.stringify({refundId,reference:input.reference.trim(),note:input.note.trim(),fullyRefunded,loyaltyPointsRestored:loyaltyReversal.points,campaignPointsReversed:campaignClawback.pointsReversed,campaignPointsRecovered:campaignClawback.pointsRecovered,campaignClawbackDebt:campaignClawback.pointsDebtCreated})},transaction:tx});
  await queueCustomerOrderNotificationInTransaction(tx,tenantId,{userId:refund.customer_user_id,customerId:refund.customer_id,
   orderId:refund.order_id,orderNumber:refund.order_number,status:fullyRefunded?"refunded":"partially_refunded",totalMinor:String(refund.amount_minor),
   currencyCode:String(refund.currency_code).trim(),eventCode:fullyRefunded?"order-refunded":"order-partially-refunded"});
  return {refundId,status:"confirmed",orderId:refund.order_id};
 });
}

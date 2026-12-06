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
import {dispatchRazorpayRefund,reconcileRazorpayRefund} from "../billing/razorpay-refund-adapter.js";
import {calculateCumulativeReturnValueMinor} from "./return-value-contract.js";

const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode})};
const fingerprint=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const returnQuantityPattern=/^\d{1,12}(\.\d{1,3})?$/;
const returnQuantityMilli=(value:string)=>{const [whole,fraction=""]=value.split(".");return BigInt(whole)*1000n+BigInt((fraction+"000").slice(0,3));};

export async function createOrderCancellationRequest(tenantId:string,userId:string,orderId:string,input:{idempotencyKey:string;reason:string;returnLines?:Array<{orderLineId:string;quantity:string}>},storeId?:string){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))fail("INVALID_CANCELLATION_IDEMPOTENCY_KEY",400);
 const reason=input.reason.trim();if(reason.length<5)fail("CANCELLATION_REASON_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`
   SELECT o.id,o.store_id AS "storeId",o.customer_id AS "customerId",o.status,o.payment_status AS "paymentStatus",
    o.payment_method AS "paymentMethod",o.fulfilment_method AS "fulfilmentMethod",o.order_number AS "orderNumber",o.total_minor AS "totalMinor",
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
  let requestedReturnLines:Array<{orderLineId:string;quantity:string}>=[];
  if(requestType==="return"){
   const orderLines=await sequelize.query<any>(`SELECT id,quantity::text AS quantity
    FROM commerce.order_lines WHERE tenant_id=:tenantId AND order_id=:orderId ORDER BY line_number,id`,
    {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
   if(!orderLines.length)fail("RETURN_ORDER_LINES_NOT_FOUND",409);
   const selected=input.returnLines??orderLines.map((line:any)=>({orderLineId:String(line.id),quantity:String(line.quantity)}));
   if(!selected.length||selected.length>100||new Set(selected.map(line=>line.orderLineId)).size!==selected.length)
    fail("INVALID_RETURN_REQUEST_LINE_SCOPE",400);
   const byId=new Map(orderLines.map((line:any)=>[String(line.id),line]));
   requestedReturnLines=selected.map(line=>{
    if(!returnQuantityPattern.test(line.quantity)||returnQuantityMilli(line.quantity)<=0n)fail("INVALID_RETURN_REQUEST_QUANTITY",400);
    const source=byId.get(line.orderLineId);if(!source)fail("RETURN_REQUEST_LINE_NOT_IN_ORDER",400);
    if(returnQuantityMilli(line.quantity)>returnQuantityMilli(String(source.quantity)))fail("RETURN_REQUEST_QUANTITY_EXCEEDS_ORDERED",400);
    return {orderLineId:line.orderLineId,quantity:line.quantity};
   });
   for(const line of requestedReturnLines)await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
    {replacements:{key:"order-return-scope:"+tenantId+":"+orderId+":"+line.orderLineId},transaction:tx});
   const openScope=await sequelize.query<any>(`SELECT s.order_line_id FROM commerce.order_return_requested_lines s
    JOIN commerce.order_cancellation_requests r ON r.id=s.request_id AND r.tenant_id=s.tenant_id
    WHERE s.tenant_id=:tenantId AND s.order_id=:orderId AND r.idempotency_key<>:key
     AND r.request_type='return' AND r.status IN ('requested','approved','refund_pending','manual_refund_review')
     AND s.order_line_id IN (:lineIds) LIMIT 1`,
    {replacements:{tenantId,orderId,key:input.idempotencyKey,lineIds:requestedReturnLines.map(line=>line.orderLineId)},type:QueryTypes.SELECT,transaction:tx});
   const openExchangeScope=await sequelize.query<any>(`SELECT 1 FROM commerce.order_exchange_quote_return_lines l
    JOIN commerce.order_exchange_quotes q ON q.id=l.quote_id AND q.tenant_id=l.tenant_id
    WHERE l.tenant_id=:tenantId AND q.order_id=:orderId AND l.order_line_id IN (:lineIds)
     AND (q.status='accepted' OR (q.status='quoted' AND q.expires_at>now())) LIMIT 1`,
    {replacements:{tenantId,orderId,lineIds:requestedReturnLines.map(line=>line.orderLineId)},type:QueryTypes.SELECT,transaction:tx});
   if(openScope.length||openExchangeScope.length)fail("RETURN_REQUEST_ALREADY_OPEN_FOR_LINE",409);
   const existingScope=await sequelize.query<any>(`SELECT s.order_line_id AS "orderLineId",
     (COALESCE(sum(s.quantity),0)+COALESCE((SELECT sum(x.quantity) FROM commerce.order_exchange_quote_return_lines x
       JOIN commerce.order_exchange_quotes q ON q.id=x.quote_id AND q.tenant_id=x.tenant_id
       WHERE x.tenant_id=s.tenant_id AND q.order_id=s.order_id AND x.order_line_id=s.order_line_id
        AND (q.status IN ('accepted','fulfilled') OR (q.status='quoted' AND q.expires_at>now()))),0))::text AS "reservedQuantity"
    FROM commerce.order_return_requested_lines s
    JOIN commerce.order_cancellation_requests r ON r.id=s.request_id AND r.tenant_id=s.tenant_id
    WHERE s.tenant_id=:tenantId AND s.order_id=:orderId AND r.idempotency_key<>:key
     AND r.request_type='return' AND r.status<>'rejected'
    GROUP BY s.order_line_id,s.tenant_id,s.order_id`,
    {replacements:{tenantId,orderId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
   const reservedByLine=new Map(existingScope.map((row:any)=>[String(row.orderLineId),String(row.reservedQuantity)]));
   for(const line of requestedReturnLines){
    const source=byId.get(line.orderLineId)!;
    const reserved=returnQuantityMilli(reservedByLine.get(line.orderLineId)??"0");
    if(reserved+returnQuantityMilli(line.quantity)>returnQuantityMilli(String(source.quantity)))
     fail("RETURN_REQUEST_QUANTITY_ALREADY_RESERVED",409);
   }
  }else if(input.returnLines?.length)fail("CANCELLATION_REQUEST_CANNOT_INCLUDE_RETURN_LINES",400);
  let returnDeliveryProof:any=null;
  if(requestType==="return"&&order.fulfilmentMethod==="delivery"){
   const proofs=await sequelize.query<any>(`SELECT d.id AS "deliveryId",p.id AS "proofId",p.driver_user_id AS "driverUserId",p.created_at AS "proofCreatedAt"
    FROM delivery.deliveries d JOIN delivery.delivery_proofs p ON p.delivery_id=d.id AND p.tenant_id=d.tenant_id
    WHERE d.tenant_id=:tenantId AND d.order_id=:orderId AND d.status='delivered'
    ORDER BY p.created_at DESC,p.id DESC LIMIT 1`,
    {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
   if(!proofs.length)fail("RETURN_REQUIRES_VERIFIED_DELIVERY_PROOF",409);
   returnDeliveryProof=proofs[0];
  }
  const requestFingerprint=fingerprint({orderId,requestType,reason,returnLines:requestedReturnLines});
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
  if(requestedReturnLines.length){
   for(const line of requestedReturnLines)await sequelize.query(`INSERT INTO commerce.order_return_requested_lines
    (tenant_id,request_id,order_id,order_line_id,quantity)
    VALUES(:tenantId,:requestId,:orderId,:lineId,:quantity)`,
    {replacements:{tenantId,requestId:inserted[0].id,orderId,lineId:line.orderLineId,quantity:line.quantity},transaction:tx});
  }
  if(returnDeliveryProof){
   await sequelize.query(`INSERT INTO commerce.order_return_delivery_proof_links
    (tenant_id,request_id,order_id,delivery_id,proof_id,driver_user_id,proof_created_at)
    VALUES(:tenantId,:requestId,:orderId,:deliveryId,:proofId,:driverUserId,:proofCreatedAt)`,
    {replacements:{tenantId,requestId:inserted[0].id,orderId,deliveryId:returnDeliveryProof.deliveryId,
     proofId:returnDeliveryProof.proofId,driverUserId:returnDeliveryProof.driverUserId,proofCreatedAt:returnDeliveryProof.proofCreatedAt},transaction:tx});
  }
  await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,from_status,to_status,actor_user_id,metadata)
   VALUES(:tenantId,:orderId,:eventType,:status,:status,:userId,:metadata)`,
   {replacements:{tenantId,orderId,eventType:requestType==="return"?"return_requested":"cancellation_requested",status:order.status,userId,
    metadata:JSON.stringify({requestId:inserted[0].id,reason})},transaction:tx});
  return {...inserted[0],replayed:false};
 });
}

export async function listCustomerReturnableLines(tenantId:string,userId:string,orderId:string,storeId?:string){
 return withTenantTransaction(tenantId,async tx=>{
  const orders=await sequelize.query<any>(`SELECT id FROM commerce.orders
   WHERE tenant_id=:tenantId AND id=:orderId AND status='completed'
    AND (:storeId IS NULL OR store_id=:storeId)
    AND customer_id IN (SELECT id FROM commerce.customers WHERE tenant_id=:tenantId AND user_id=:userId)`,
   {replacements:{tenantId,orderId,userId,storeId:storeId??null},type:QueryTypes.SELECT,transaction:tx});
  if(!orders.length)fail("RETURNABLE_ORDER_NOT_FOUND",404);
  return sequelize.query<any>(`SELECT ol.id AS "orderLineId",ol.line_number AS "lineNumber",ol.sku,
   ol.product_name AS "productName",ol.quantity::text AS "orderedQuantity",
   GREATEST(ol.quantity
    -COALESCE((SELECT sum(s.quantity) FROM commerce.order_return_requested_lines s
      JOIN commerce.order_cancellation_requests r ON r.id=s.request_id AND r.tenant_id=s.tenant_id
      WHERE s.tenant_id=ol.tenant_id AND s.order_id=ol.order_id AND s.order_line_id=ol.id
       AND r.request_type='return' AND r.status<>'rejected'),0)
    -COALESCE((SELECT sum(x.quantity) FROM commerce.order_exchange_quote_return_lines x
      JOIN commerce.order_exchange_quotes q ON q.id=x.quote_id AND q.tenant_id=x.tenant_id
      WHERE x.tenant_id=ol.tenant_id AND q.order_id=ol.order_id AND x.order_line_id=ol.id
       AND (q.status IN ('accepted','fulfilled') OR (q.status='quoted' AND q.expires_at>now()))),0),0)::text AS "remainingQuantity"
   FROM commerce.order_lines ol WHERE ol.tenant_id=:tenantId AND ol.order_id=:orderId
   ORDER BY ol.line_number,ol.id`,
   {replacements:{tenantId,orderId},type:QueryTypes.SELECT,transaction:tx});
 });
}

export async function listCustomerCancellationRequests(tenantId:string,userId:string,orderId:string,storeId?:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
  SELECT r.id,r.request_type AS "requestType",r.reason,r.status,r.resolution_note AS "resolutionNote",
   r.created_at AS "createdAt",r.reviewed_at AS "reviewedAt",r.refund_id AS "refundId",
   f.status AS "refundStatus",f.amount_minor::text AS "refundAmountMinor",f.method AS "refundMethod",
   f.provider_refund_reference AS "providerRefundReference",f.confirmed_at AS "refundConfirmedAt",
   (SELECT jsonb_build_object('id',rs.id,'status',rs.status,'providerStatus',rs.provider_status,'trackingCode',rs.tracking_code,'pickupLocation',rs.pickup_location,'createdAt',rs.created_at,'updatedAt',rs.updated_at) FROM delivery.carrier_return_shipments rs WHERE rs.tenant_id=r.tenant_id AND rs.return_request_id=r.id ORDER BY rs.created_at DESC LIMIT 1) AS "reversePickup",
   COALESCE((SELECT jsonb_agg(jsonb_build_object('eventType',e.event_type,'providerReference',e.provider_reference,'occurredAt',e.occurred_at) ORDER BY e.occurred_at,e.id)
    FROM commerce.order_refund_events e WHERE e.tenant_id=r.tenant_id AND e.refund_id=f.id),'[]'::jsonb) AS "refundEvents",
   COALESCE((SELECT jsonb_agg(jsonb_build_object('orderLineId',s.order_line_id,'quantity',s.quantity::text,'productName',ol.product_name,'sku',ol.sku,'lineNumber',ol.line_number) ORDER BY s.created_at)
    FROM commerce.order_return_requested_lines s JOIN commerce.order_lines ol ON ol.id=s.order_line_id AND ol.tenant_id=s.tenant_id WHERE s.tenant_id=r.tenant_id AND s.request_id=r.id),'[]'::jsonb) AS "returnLines"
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
   f.id AS "refundId",f.status AS "refundStatus",f.amount_minor::text AS "refundAmountMinor",f.method AS "refundMethod",f.provider_refund_reference AS "providerRefundReference",f.last_dispatch_error AS "refundDispatchError",
   r.approved_refund_amount_minor::text AS "approvedRefundAmountMinor",ic.id AS "inspectionCompletionId",ic.completed_at AS "inspectionCompletedAt",
   ic.inspected_line_count AS "inspectedLineCount",ic.inspected_quantity::text AS "inspectedQuantity",
   (SELECT jsonb_build_object('id',rs.id,'status',rs.status,'providerStatus',rs.provider_status,'trackingCode',rs.tracking_code,'pickupLocation',rs.pickup_location,'createdAt',rs.created_at,'updatedAt',rs.updated_at) FROM delivery.carrier_return_shipments rs WHERE rs.tenant_id=r.tenant_id AND rs.return_request_id=r.id ORDER BY rs.created_at DESC LIMIT 1) AS "reversePickup",
   COALESCE((SELECT jsonb_agg(jsonb_build_object('orderLineId',s.order_line_id,'quantity',s.quantity::text) ORDER BY s.created_at)
    FROM commerce.order_return_requested_lines s WHERE s.tenant_id=r.tenant_id AND s.request_id=r.id),'[]'::jsonb) AS "requestedReturnLines",
   (SELECT l.proof_id FROM commerce.order_return_delivery_proof_links l WHERE l.tenant_id=r.tenant_id AND l.request_id=r.id) AS "deliveryProofId",
   (SELECT l.delivery_id FROM commerce.order_return_delivery_proof_links l WHERE l.tenant_id=r.tenant_id AND l.request_id=r.id) AS "deliveryId",
   (SELECT l.driver_user_id FROM commerce.order_return_delivery_proof_links l WHERE l.tenant_id=r.tenant_id AND l.request_id=r.id) AS "deliveryProofDriverId",
   (SELECT l.proof_created_at FROM commerce.order_return_delivery_proof_links l WHERE l.tenant_id=r.tenant_id AND l.request_id=r.id) AS "deliveryProofAt"
  FROM commerce.order_cancellation_requests r
  JOIN commerce.orders o ON o.id=r.order_id AND o.tenant_id=r.tenant_id
  JOIN commerce.customers c ON c.id=r.customer_id AND c.tenant_id=r.tenant_id
  LEFT JOIN commerce.order_refunds f ON f.tenant_id=r.tenant_id AND f.id=r.refund_id
  LEFT JOIN commerce.order_return_inspection_completions ic ON ic.tenant_id=r.tenant_id AND ic.request_id=r.id
  WHERE r.tenant_id=:tenantId AND r.store_id=:storeId AND (:status IS NULL OR r.status=:status)
  ORDER BY r.created_at ASC LIMIT 200`,
  {replacements:{tenantId,storeId,status:status??null},type:QueryTypes.SELECT,transaction:tx}));
}

async function markCommerceRefundManualReview(tenantId:string,refundId:string,code:string){
 await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("UPDATE commerce.order_refunds SET status=CASE WHEN status='confirmed' THEN status ELSE 'manual_review' END,last_dispatch_error=:code,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:refundId,code},transaction:tx});
  await sequelize.query("UPDATE commerce.order_cancellation_requests SET status=CASE WHEN status='completed' THEN status ELSE 'manual_refund_review' END,updated_at=now() WHERE tenant_id=:tenantId AND refund_id=:id",
   {replacements:{tenantId,id:refundId},transaction:tx});
 });
}
async function dispatchCommerceRefund(tenantId:string,refund:any,actorId:string){
 if(refund.providerCode==="razorpay"&&process.env.RAZORPAY_REFUNDS_ENABLED==="true"){
  if(!process.env.RAZORPAY_KEY_ID||!process.env.RAZORPAY_KEY_SECRET||!process.env.RAZORPAY_REFUND_WEBHOOK_SECRET){
   await markCommerceRefundManualReview(tenantId,refund.id,"RAZORPAY_REFUND_NOT_CONFIGURED");
   return {status:"manual_review",refundId:refund.id};
  }
  try{
   const rows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT f.payment_id AS "paymentId",f.order_id AS "orderId",
    o.store_id AS "storeId" FROM commerce.order_refunds f JOIN commerce.orders o
    ON o.id=f.order_id AND o.tenant_id=f.tenant_id WHERE f.tenant_id=:tenantId AND f.id=:refundId`,
    {replacements:{tenantId,refundId:refund.id},type:QueryTypes.SELECT,transaction:tx}));
   if(!rows.length||!rows[0].paymentId||!refund.originalProviderReference){
    await markCommerceRefundManualReview(tenantId,refund.id,"RAZORPAY_REFUND_PAYMENT_REFERENCE_MISSING");
    return {status:"manual_review",refundId:refund.id};
   }
   const execute=createProviderOperationExecutor({tenantId,providerCode:"razorpay",actorId,
    endpoint:"https://api.razorpay.com/v1/payments/"+refund.originalProviderReference+"/refund"});
   const result=await dispatchRazorpayRefund({keyId:process.env.RAZORPAY_KEY_ID,keySecret:process.env.RAZORPAY_KEY_SECRET,
    tenantId,storeId:rows[0].storeId,refundId:refund.id,orderId:rows[0].orderId,paymentId:refund.originalProviderReference,
    amountMinor:String(refund.amountMinor),currencyCode:String(refund.currencyCode).trim().toUpperCase(),execute});
   const status=result.outcome==="accepted"?"submitted":result.outcome==="rejected"?"failed":"outcome_unknown";
   await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE commerce.order_refunds SET
    status=CASE WHEN status IN ('confirmed','failed','manual_review') THEN status ELSE :status END,
    dispatch_attempts=dispatch_attempts+1,last_dispatch_status_code=:httpStatus,
    provider_refund_reference=COALESCE(provider_refund_reference,:providerReference),
    last_dispatch_error=CASE WHEN :status='failed' THEN 'PROVIDER_REJECTED' WHEN :status='outcome_unknown' THEN 'PROVIDER_OUTCOME_UNKNOWN' ELSE NULL END,
    updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
    {replacements:{tenantId,id:refund.id,status,httpStatus:result.statusCode,providerReference:result.providerReference},transaction:tx}));
   if(result.providerReference&&result.providerStatus&&result.payloadHash&&["processed","failed"].includes(result.providerStatus)){
    await confirmCommerceOrderRefund(tenantId,{refundId:refund.id,providerCode:"razorpay",
     providerEventId:"razorpay-refund-response:"+refund.id+":"+result.providerReference,
     providerReference:result.providerReference,amountMinor:String(refund.amountMinor),
     currencyCode:String(refund.currencyCode).trim().toUpperCase(),payloadHash:result.payloadHash,
     success:result.providerStatus==="processed"});
   }
   if(status==="failed")await markCommerceRefundManualReview(tenantId,refund.id,"PROVIDER_REJECTED");
   return {status:result.providerStatus==="processed"?"confirmed":status,refundId:refund.id,providerReference:result.providerReference};
  }catch(error:any){
   const code=String(error?.message??"PROVIDER_DISPATCH_EXCEPTION"),statusCode=Number(error?.statusCode??0);
   if(["RAZORPAY_PAYMENT_NOT_REFUNDABLE","RAZORPAY_REFUND_REQUIRES_INR","RAZORPAY_REFUND_AMOUNT_INVALID",
    "RAZORPAY_REFUND_PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH"].includes(code)||
    (statusCode>=400&&statusCode<500&&![408,409,425,429].includes(statusCode))){
    await markCommerceRefundManualReview(tenantId,refund.id,code);
    return {status:"manual_review",refundId:refund.id};
   }
   await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE commerce.order_refunds SET status=CASE WHEN status='confirmed' THEN status ELSE 'outcome_unknown' END,
    dispatch_attempts=dispatch_attempts+1,last_dispatch_error='PROVIDER_DISPATCH_EXCEPTION',updated_at=now()
    WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:refund.id},transaction:tx}));
   return {status:"outcome_unknown",refundId:refund.id};
  }
 }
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
  await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE commerce.order_refunds SET
   status=CASE WHEN status IN ('confirmed','failed','manual_review') THEN status ELSE :status END,
   dispatch_attempts=dispatch_attempts+1,last_dispatch_status_code=:httpStatus,
   provider_refund_reference=COALESCE(provider_refund_reference,:providerReference),
   last_dispatch_error=CASE WHEN :status='failed' THEN 'PROVIDER_REJECTED' WHEN :status='outcome_unknown' THEN 'PROVIDER_OUTCOME_UNKNOWN' ELSE NULL END,
   updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,
   {replacements:{tenantId,id:refund.id,status,httpStatus:result.statusCode,providerReference:result.providerReference},transaction:tx}));
  if(status==="failed")await markCommerceRefundManualReview(tenantId,refund.id,"PROVIDER_REJECTED");
  return {status,refundId:refund.id,providerReference:result.providerReference};
 }catch(error){
  await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE commerce.order_refunds SET status=CASE WHEN status='confirmed' THEN status ELSE 'outcome_unknown' END,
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
   const orderTotal=BigInt(request.total_minor);
   let calculatedReturnValue=orderTotal;
   if(request.request_type==="return"){
    const reviewScope=await sequelize.query<any>("SELECT order_line_id AS id FROM commerce.order_return_requested_lines WHERE tenant_id=:tenantId AND request_id=:requestId",
     {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
    for(const line of reviewScope)await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
     {replacements:{key:"order-return-scope:"+tenantId+":"+request.order_id+":"+line.id},transaction:tx});
    const activeLines=await sequelize.query<any>(`SELECT 1 FROM commerce.order_return_requested_lines s
     JOIN commerce.order_cancellation_requests r ON r.id=s.request_id AND r.tenant_id=s.tenant_id
     WHERE s.tenant_id=:tenantId AND s.order_id=:orderId AND r.id<>:requestId AND r.request_type='return'
      AND r.status IN ('requested','approved','refund_pending','manual_refund_review')
      AND s.order_line_id IN (SELECT order_line_id FROM commerce.order_return_requested_lines WHERE tenant_id=:tenantId AND request_id=:requestId)
     LIMIT 1`,{replacements:{tenantId,orderId:request.order_id,requestId},type:QueryTypes.SELECT,transaction:tx});
    const activeExchangeLines=await sequelize.query<any>(`SELECT 1 FROM commerce.order_exchange_quote_return_lines l
     JOIN commerce.order_exchange_quotes q ON q.id=l.quote_id AND q.tenant_id=l.tenant_id
     WHERE l.tenant_id=:tenantId AND q.order_id=:orderId
      AND l.order_line_id IN (SELECT order_line_id FROM commerce.order_return_requested_lines WHERE tenant_id=:tenantId AND request_id=:requestId)
      AND (q.status='accepted' OR (q.status='quoted' AND q.expires_at>now())) LIMIT 1`,
     {replacements:{tenantId,orderId:request.order_id,requestId},type:QueryTypes.SELECT,transaction:tx});
    if(activeLines.length||activeExchangeLines.length)fail("RETURN_REQUEST_ALREADY_OPEN_FOR_LINE",409);
    const scope=await sequelize.query<any>(`SELECT s.order_line_id,s.quantity::text AS requested_quantity,
     ol.quantity::text AS ordered_quantity,ol.total_minor::text AS line_total_minor,
     (COALESCE((SELECT sum(ps.quantity) FROM commerce.order_return_requested_lines ps
      JOIN commerce.order_cancellation_requests pr ON pr.id=ps.request_id AND pr.tenant_id=ps.tenant_id
      WHERE ps.tenant_id=s.tenant_id AND ps.order_id=s.order_id AND ps.order_line_id=s.order_line_id
       AND pr.request_type='return' AND pr.id<>:requestId AND pr.status<>'rejected'),0)
      +COALESCE((SELECT sum(x.quantity) FROM commerce.order_exchange_quote_return_lines x
       JOIN commerce.order_exchange_quotes q ON q.id=x.quote_id AND q.tenant_id=x.tenant_id
       WHERE x.tenant_id=s.tenant_id AND q.order_id=s.order_id AND x.order_line_id=s.order_line_id
        AND q.status IN ('accepted','fulfilled')),0))::text AS previous_returned_quantity
     FROM commerce.order_return_requested_lines s JOIN commerce.order_lines ol
      ON ol.id=s.order_line_id AND ol.tenant_id=s.tenant_id
     WHERE s.tenant_id=:tenantId AND s.request_id=:requestId ORDER BY ol.line_number`,
     {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
    if(!scope.length)fail("RETURN_REQUEST_LINE_SCOPE_MISSING",409);
    calculatedReturnValue=scope.reduce((sum:bigint,line:any)=>sum+BigInt(calculateCumulativeReturnValueMinor({
     lineTotalMinor:String(line.line_total_minor),orderedQuantity:String(line.ordered_quantity),
     previousReturnedQuantity:String(line.previous_returned_quantity),requestedQuantity:String(line.requested_quantity)
    })),0n);
    if(calculatedReturnValue<=0n)fail("RETURN_VALUE_ROUNDS_TO_ZERO",409);
   }
   const requestedRefund=refundAmountMinor?BigInt(refundAmountMinor):calculatedReturnValue;
   if(requestedRefund<=0n||requestedRefund>orderTotal)fail("ORDER_REFUND_AMOUNT_OUT_OF_RANGE",400);
   if(request.request_type==="return"&&requestedRefund>calculatedReturnValue)fail("ORDER_REFUND_EXCEEDS_RETURN_LINE_VALUE",409);
   if(request.request_type==="cancellation"&&requestedRefund!==orderTotal)fail("CANCELLATION_REQUIRES_FULL_REFUND");
   const priorRefunds=await sequelize.query<any>(`SELECT
    (COALESCE((SELECT SUM(f.amount_minor) FROM commerce.order_refunds f WHERE f.tenant_id=:tenantId AND f.order_id=:orderId AND f.status IN ('pending_dispatch','submitted','outcome_unknown','manual_review','confirmed')),0)
    +COALESCE((SELECT SUM(r.approved_refund_amount_minor) FROM commerce.order_cancellation_requests r WHERE r.tenant_id=:tenantId AND r.order_id=:orderId AND r.id<>:requestId AND r.request_type='return' AND r.status='approved'),0))::text AS reserved_minor`,{replacements:{tenantId,orderId:request.order_id,requestId},type:QueryTypes.SELECT,transaction:tx});
   if(BigInt(priorRefunds[0]?.reserved_minor??"0")+requestedRefund>orderTotal)fail("ORDER_REFUND_EXCEEDS_REMAINING_PAID_AMOUNT",409);
   if(request.request_type==="return"){
    await sequelize.query(`UPDATE commerce.order_cancellation_requests SET status='approved',approved_refund_amount_minor=:amount,
     reviewed_by=:actor,reviewed_at=now(),resolution_note=:note,updated_at=now()
     WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id:requestId,amount:requestedRefund.toString(),actor,note:note.trim()},transaction:tx});
    requestStatus="approved";
   }else{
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
   }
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


export async function completeOrderReturnInspection(tenantId:string,storeId:string,actorId:string,requestId:string,note:string){
 if(note.trim().length<8)fail("RETURN_INSPECTION_COMPLETION_NOTE_REQUIRED",400);
 const result=await withTenantTransaction(tenantId,async tx=>{
  const requests=await sequelize.query<any>(`SELECT r.id,r.order_id,r.request_type,r.status,r.approved_refund_amount_minor::text AS approved_refund_amount_minor,
   o.status AS order_status,o.payment_status,o.payment_method,o.fulfilment_method,o.total_minor::text AS total_minor,o.currency_code,
   p.id AS payment_id,p.status AS provider_payment_status,p.provider_code,p.provider_reference
   FROM commerce.order_cancellation_requests r
   JOIN commerce.orders o ON o.id=r.order_id AND o.tenant_id=r.tenant_id
   LEFT JOIN commerce.order_payments p ON p.tenant_id=o.tenant_id AND p.order_id=o.id AND p.status='confirmed'
   WHERE r.tenant_id=:tenantId AND r.store_id=:storeId AND r.id=:requestId
   FOR UPDATE OF r,o`,{replacements:{tenantId,storeId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!requests.length)fail("RETURN_REQUEST_NOT_FOUND",404);
  const request=requests[0];
  if(request.request_type!=="return"||request.order_status!=="completed"||request.status!=="approved")fail("RETURN_INSPECTION_COMPLETION_NOT_ALLOWED");
  if(request.fulfilment_method==="delivery"){
   const proof=await sequelize.query<any>(`SELECT l.proof_id FROM commerce.order_return_delivery_proof_links l
    JOIN delivery.deliveries d ON d.id=l.delivery_id AND d.tenant_id=l.tenant_id AND d.status='delivered'
    JOIN delivery.delivery_proofs p ON p.id=l.proof_id AND p.delivery_id=l.delivery_id AND p.tenant_id=l.tenant_id
     AND p.driver_user_id=l.driver_user_id AND p.created_at=l.proof_created_at
    WHERE l.tenant_id=:tenantId AND l.request_id=:requestId AND l.order_id=:orderId
     AND d.order_id=l.order_id LIMIT 1`,
    {replacements:{tenantId,requestId,orderId:request.order_id},type:QueryTypes.SELECT,transaction:tx});
   if(!proof.length)fail("RETURN_REQUIRES_LINKED_POD_EVIDENCE",409);
  }
  const reversePickup=await sequelize.query<any>("SELECT status FROM delivery.carrier_return_shipments WHERE tenant_id=:tenantId AND store_id=:storeId AND return_request_id=:requestId AND carrier_code='delhivery'",{replacements:{tenantId,storeId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(reversePickup.length&&!['delivered_to_warehouse','cancelled'].includes(String(reversePickup[0].status)))fail("RETURN_REVERSE_PICKUP_NOT_RECEIVED",409);
  const stats=await sequelize.query<any>(`WITH per_line AS(
   SELECT s.order_line_id,s.quantity AS requested_quantity,
    COALESCE(sum(rl.quantity) FILTER(WHERE rl.status IN ('restocked','disposed')),0) AS inspected_quantity,
    count(rl.id) FILTER(WHERE rl.status IN ('restocked','disposed'))::int AS final_count,
    count(rl.id) FILTER(WHERE rl.status='processing')::int AS incomplete_count
   FROM commerce.order_return_requested_lines s
   LEFT JOIN commerce.order_return_lines rl ON rl.tenant_id=s.tenant_id AND rl.request_id=s.request_id AND rl.order_line_id=s.order_line_id
   WHERE s.tenant_id=:tenantId AND s.request_id=:requestId GROUP BY s.order_line_id,s.quantity)
   SELECT count(*)::int AS line_count,
    count(*) FILTER(WHERE inspected_quantity=requested_quantity AND final_count>0 AND incomplete_count=0)::int AS completed_line_count,
    count(*) FILTER(WHERE inspected_quantity<>requested_quantity OR final_count=0 OR incomplete_count>0)::int AS incomplete_line_count,
    COALESCE(sum(inspected_quantity),0)::text AS inspected_quantity FROM per_line`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  const summary=stats[0];
  if(Number(summary.line_count)<1||Number(summary.completed_line_count)!==Number(summary.line_count)||Number(summary.incomplete_line_count)>0)
   fail("RETURN_INSPECTION_LINES_NOT_COMPLETE");
  const inserted=await sequelize.query<any>(`INSERT INTO commerce.order_return_inspection_completions
   (tenant_id,request_id,order_id,inspected_line_count,inspected_quantity,note,completed_by)
   VALUES(:tenantId,:requestId,:orderId,:lineCount,:quantity,:note,:actor)
   ON CONFLICT(tenant_id,request_id) DO NOTHING RETURNING id,completed_at`,
   {replacements:{tenantId,requestId,orderId:request.order_id,lineCount:summary.line_count,quantity:summary.inspected_quantity,note:note.trim(),actor:actorId},
    type:QueryTypes.SELECT,transaction:tx});
  if(!inserted.length){
   const prior=await sequelize.query<any>("SELECT id,completed_at FROM commerce.order_return_inspection_completions WHERE tenant_id=:tenantId AND request_id=:requestId",
    {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
   return {requestId,completionId:prior[0]?.id,completedAt:prior[0]?.completed_at,replayed:true,refund:null};
  }
  let refund:any=null;
  if(request.approved_refund_amount_minor!==null){
   const amount=BigInt(request.approved_refund_amount_minor);
   if(amount<=0n||amount>BigInt(request.total_minor))fail("APPROVED_RETURN_REFUND_AMOUNT_INVALID",409);
   const providerPayment=request.payment_method==="online"&&request.payment_id&&request.provider_payment_status==="confirmed";
   const refundStatus=providerPayment?"pending_dispatch":"manual_review";
   const insertedRefund=await sequelize.query<any>(`INSERT INTO commerce.order_refunds
    (tenant_id,order_id,cancellation_request_id,payment_id,method,provider_code,original_provider_reference,
     amount_minor,currency_code,status,idempotency_key,requested_by)
    VALUES(:tenantId,:orderId,:requestId,:paymentId,:method,:providerCode,:providerReference,
     :amount,:currency,:status,:key,:actor)
    ON CONFLICT(tenant_id,idempotency_key) DO NOTHING
    RETURNING id,amount_minor::text AS "amountMinor",currency_code AS "currencyCode",provider_code AS "providerCode",
     original_provider_reference AS "originalProviderReference",status,method`,
    {replacements:{tenantId,orderId:request.order_id,requestId,paymentId:providerPayment?request.payment_id:null,
     method:providerPayment?"provider":"manual",providerCode:providerPayment?request.provider_code:null,
     providerReference:providerPayment?request.provider_reference:null,amount:amount.toString(),
     currency:String(request.currency_code).trim(),status:refundStatus,key:"commerce-order-return-refund:"+requestId,actor:actorId},
     type:QueryTypes.SELECT,transaction:tx});
   refund=insertedRefund[0];
   if(!refund)fail("ORDER_RETURN_REFUND_ALREADY_CREATED",409);
   await sequelize.query(`UPDATE commerce.order_cancellation_requests SET refund_id=:refundId,status=:status,updated_at=now()
    WHERE tenant_id=:tenantId AND id=:requestId`,{replacements:{tenantId,refundId:refund.id,status:providerPayment?"refund_pending":"manual_refund_review",requestId},transaction:tx});
  }
  await sequelize.query(`INSERT INTO commerce.order_events(tenant_id,order_id,event_type,from_status,to_status,actor_user_id,metadata)
   VALUES(:tenantId,:orderId,'return_inspection_completed',:status,:status,:actor,:metadata)`,
   {replacements:{tenantId,orderId:request.order_id,status:request.order_status,actor:actorId,
    metadata:JSON.stringify({requestId,completionId:inserted[0].id,inspectedLineCount:summary.line_count,inspectedQuantity:summary.inspected_quantity,refundId:refund?.id??null})},transaction:tx});
  return {requestId,completionId:inserted[0].id,completedAt:inserted[0].completed_at,replayed:false,refund};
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
  if(refund.provider_refund_reference&&refund.provider_refund_reference!==input.providerReference)fail("ORDER_REFUND_PROVIDER_REFERENCE_MISMATCH",409);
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

async function getStoreProviderRefund(tenantId:string,storeId:string,refundId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT f.id,f.order_id AS "orderId",f.payment_id AS "paymentId",
   f.provider_code AS "providerCode",f.original_provider_reference AS "originalProviderReference",
   f.provider_refund_reference AS "providerRefundReference",f.amount_minor::text AS "amountMinor",
   f.currency_code AS "currencyCode",f.status,f.method,o.store_id AS "storeId"
   FROM commerce.order_refunds f JOIN commerce.orders o ON o.id=f.order_id AND o.tenant_id=f.tenant_id
   WHERE f.tenant_id=:tenantId AND o.store_id=:storeId AND f.id=:refundId FOR UPDATE OF f`,
   {replacements:{tenantId,storeId,refundId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("ORDER_REFUND_NOT_FOUND",404);
  return rows[0];
 });
}
export async function reconcileRazorpayCommerceOrderRefund(tenantId:string,storeId:string,refundId:string){
 if(!process.env.RAZORPAY_KEY_ID||!process.env.RAZORPAY_KEY_SECRET||process.env.RAZORPAY_REFUNDS_ENABLED!=="true")
  fail("RAZORPAY_REFUNDS_NOT_CONFIGURED",503);
 const refund=await getStoreProviderRefund(tenantId,storeId,refundId);
 if(refund.method!=="provider"||refund.providerCode!=="razorpay"||!refund.originalProviderReference)
  fail("RAZORPAY_REFUND_NOT_ELIGIBLE_FOR_RECONCILIATION",409);
 const result=await reconcileRazorpayRefund({keyId:process.env.RAZORPAY_KEY_ID,keySecret:process.env.RAZORPAY_KEY_SECRET,
  paymentId:refund.originalProviderReference,tenantId,refundId,amountMinor:refund.amountMinor,currencyCode:refund.currencyCode});
 if(result.status==="not_found")return {status:"not_found",refundId};
 if(result.status==="pending"){
  await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE commerce.order_refunds SET status=CASE WHEN status='confirmed' THEN status ELSE 'submitted' END,
   provider_refund_reference=COALESCE(provider_refund_reference,:reference),last_dispatch_error=NULL,updated_at=now()
   WHERE tenant_id=:tenantId AND id=:refundId`,{replacements:{tenantId,refundId,reference:result.providerReference},transaction:tx}));
  return {status:"submitted",refundId,providerReference:result.providerReference};
 }
 const confirmed=await confirmCommerceOrderRefund(tenantId,{refundId,providerCode:"razorpay",
  providerEventId:"razorpay-refund-reconcile:"+refundId+":"+result.providerReference,
  providerReference:result.providerReference!,amountMinor:refund.amountMinor,currencyCode:refund.currencyCode,
  payloadHash:result.payloadHash!,success:result.status==="processed"});
 return {...confirmed,providerReference:result.providerReference};
}
export async function retryRazorpayCommerceOrderRefund(tenantId:string,storeId:string,actorId:string,refundId:string){
 if(process.env.RAZORPAY_REFUNDS_ENABLED!=="true")fail("RAZORPAY_REFUNDS_NOT_CONFIGURED",503);
 const refund=await getStoreProviderRefund(tenantId,storeId,refundId);
 if(refund.method!=="provider"||refund.providerCode!=="razorpay"||refund.status!=="outcome_unknown"||!refund.originalProviderReference)
  fail("RAZORPAY_REFUND_NOT_RETRYABLE",409);
 const existing=await reconcileRazorpayCommerceOrderRefund(tenantId,storeId,refundId);
 if(existing.status!=="not_found")return existing;
 return dispatchCommerceRefund(tenantId,{id:refund.id,providerCode:refund.providerCode,
  amountMinor:refund.amountMinor,currencyCode:refund.currencyCode,
  originalProviderReference:refund.originalProviderReference},actorId);
}

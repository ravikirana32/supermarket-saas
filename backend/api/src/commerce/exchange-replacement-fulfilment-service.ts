import {QueryTypes} from "sequelize";
import {createHash,createHmac,randomInt,timingSafeEqual} from "node:crypto";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {fulfillReservation} from "../inventory/service.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
export async function createOrderExchangeReplacementFulfilment(tenantId:string,storeId:string,actorId:string,quoteId:string,input:{idempotencyKey:string;note:string}){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey)||input.note.trim().length<5)fail("EXCHANGE_FULFILMENT_METADATA_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:"exchange-fulfilment:"+tenantId+":"+quoteId},transaction:tx});
  const q=await sequelize.query<any>(`SELECT q.id,q.status,q.order_id AS "orderId",q.store_id AS "storeId",q.quote_snapshot->'addressSnapshot' AS "addressSnapshot",
   s.status AS "settlementStatus",r.id AS "reservationRequestId",r.status AS "reservationStatus"
   FROM commerce.order_exchange_quotes q JOIN commerce.order_exchange_settlements s ON s.quote_id=q.id AND s.tenant_id=q.tenant_id
   LEFT JOIN commerce.order_exchange_replacement_reservation_requests r ON r.quote_id=q.id AND r.tenant_id=q.tenant_id
   WHERE q.tenant_id=:tenantId AND q.store_id=:storeId AND q.id=:quoteId FOR UPDATE OF q,s`,
   {replacements:{tenantId,storeId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!q.length)fail("ORDER_EXCHANGE_QUOTE_NOT_FOUND",404);
  if(q[0].status!=="inspection_complete"||q[0].settlementStatus!=="settled")fail("EXCHANGE_NOT_READY_FOR_REPLACEMENT_FULFILMENT",409);
  if(q[0].reservationStatus!=="reserved")fail("EXCHANGE_REPLACEMENT_STOCK_NOT_RESERVED",409);
  const prior=await sequelize.query<any>("SELECT id,status,idempotency_key AS key FROM commerce.order_exchange_replacement_fulfilments WHERE tenant_id=:tenantId AND quote_id=:quoteId FOR UPDATE",
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].key!==input.idempotencyKey)fail("EXCHANGE_FULFILMENT_IDEMPOTENCY_CONFLICT",409);return {id:prior[0].id,status:prior[0].status,replayed:true};}
  const address=await sequelize.query<any>("SELECT address_snapshot FROM commerce.orders WHERE tenant_id=:tenantId AND id=:orderId",
   {replacements:{tenantId,orderId:q[0].orderId},type:QueryTypes.SELECT,transaction:tx});
  if(!address.length||!address[0].address_snapshot)fail("EXCHANGE_REPLACEMENT_SHIPPING_ADDRESS_MISSING",409);
  const rows=await sequelize.query<any>(`SELECT r.replacement_line_id AS "replacementLineId",r.stock_reservation_id AS "stockReservationId",
   r.variant_id AS "variantId",r.warehouse_id AS "warehouseId",r.location_id AS "locationId",r.quantity::text AS quantity,
   l.sku,l.product_name AS "productName"
   FROM commerce.order_exchange_replacement_reservations r
   JOIN commerce.order_exchange_quote_replacement_lines l ON l.id=r.replacement_line_id AND l.tenant_id=r.tenant_id
   WHERE r.tenant_id=:tenantId AND r.request_id=:requestId AND r.status='active' ORDER BY r.created_at`,
   {replacements:{tenantId,requestId:q[0].reservationRequestId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("EXCHANGE_REPLACEMENT_RESERVATION_LINES_MISSING",409);
  const created=await sequelize.query<any>(`INSERT INTO commerce.order_exchange_replacement_fulfilments
   (tenant_id,quote_id,order_id,store_id,idempotency_key,status,shipping_address_snapshot,created_by,note)
   VALUES(:tenantId,:quoteId,:orderId,:storeId,:key,'reserved',CAST(:address AS jsonb),:actor,:note) RETURNING id,status`,
   {replacements:{tenantId,quoteId,orderId:q[0].orderId,storeId,key:input.idempotencyKey,address:JSON.stringify(address[0].address_snapshot),actor:actorId,note:input.note.trim()},type:QueryTypes.SELECT,transaction:tx});
  for(const line of rows)await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_lines
   (tenant_id,fulfilment_id,replacement_line_id,stock_reservation_id,variant_id,warehouse_id,location_id,quantity,sku,product_name,status)
   VALUES(:tenantId,:fulfilmentId,:lineId,:reservationId,:variantId,:warehouseId,:locationId,:quantity,:sku,:product,'reserved')`,
   {replacements:{tenantId,fulfilmentId:created[0].id,lineId:line.replacementLineId,reservationId:line.stockReservationId,variantId:line.variantId,
    warehouseId:line.warehouseId,locationId:line.locationId,quantity:line.quantity,sku:line.sku,product:line.productName},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_exchange_quote_events(tenant_id,quote_id,event_type,actor_user_id,metadata)
   VALUES(:tenantId,:quoteId,'replacement_fulfilment_created',:actor,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,quoteId,actor:actorId,metadata:JSON.stringify({fulfilmentId:created[0].id,lineCount:rows.length})},transaction:tx});
  return {id:created[0].id,status:"reserved",lineCount:rows.length,replayed:false};
 });
}
export async function dispatchOrderExchangeReplacementFulfilment(tenantId:string,storeId:string,actorId:string,quoteId:string){
 const claim=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT f.id,f.status FROM commerce.order_exchange_replacement_fulfilments f
   WHERE f.tenant_id=:tenantId AND f.store_id=:storeId AND f.quote_id=:quoteId FOR UPDATE`,
   {replacements:{tenantId,storeId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("EXCHANGE_REPLACEMENT_FULFILMENT_NOT_FOUND",404);
  if(rows[0].status==="inventory_issued")return {done:true,id:rows[0].id,lines:[]};
  if(!["reserved","dispatching","manual_review"].includes(rows[0].status))fail("EXCHANGE_REPLACEMENT_FULFILMENT_NOT_DISPATCHABLE",409);
  const lines=await sequelize.query<any>(`SELECT id,stock_reservation_id AS "reservationId",replacement_line_id AS "replacementLineId"
   FROM commerce.order_exchange_replacement_fulfilment_lines WHERE tenant_id=:tenantId AND fulfilment_id=:id AND status IN ('reserved','failed')
   ORDER BY created_at,id FOR UPDATE`,
   {replacements:{tenantId,id:rows[0].id},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("UPDATE commerce.order_exchange_replacement_fulfilments SET status='dispatching',updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:rows[0].id},transaction:tx});
  return {done:false,id:rows[0].id,lines};
 });
 if(claim.done)return {fulfilmentId:claim.id,status:"inventory_issued",replayed:true};
 const outcomes:any[]=[];
 for(const line of claim.lines){
  try{
   const movement=await fulfillReservation(tenantId,{reservationId:line.reservationId,idempotencyKey:"exchange-fulfilment:"+claim.id+":"+line.replacementLineId,actorUserId:actorId});
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE commerce.order_exchange_replacement_fulfilment_lines SET status='issued',stock_movement_id=:movement,issued_at=now(),last_error=NULL WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:line.id,movement:movement.id},transaction:tx}));
   outcomes.push({lineId:line.id,status:"issued",stockMovementId:movement.id});
  }catch(error:any){
   const code=String(error?.message??"EXCHANGE_FULFILMENT_ISSUE_FAILED").slice(0,180);
   await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE commerce.order_exchange_replacement_fulfilment_lines SET status='failed',last_error=:error WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:line.id,error:code},transaction:tx}));
   outcomes.push({lineId:line.id,status:"failed",error:code});
  }
 }
 const remaining=await withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT count(*)::int AS count FROM commerce.order_exchange_replacement_fulfilment_lines WHERE tenant_id=:tenantId AND fulfilment_id=:id AND status<>'issued'",
  {replacements:{tenantId,id:claim.id},type:QueryTypes.SELECT,transaction:tx}));
 const complete=Number(remaining[0].count)===0;
 await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("UPDATE commerce.order_exchange_replacement_fulfilments SET status=:status,inventory_issued_at=CASE WHEN :complete THEN now() ELSE inventory_issued_at END,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:claim.id,status:complete?"inventory_issued":"manual_review",complete},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_exchange_quote_events(tenant_id,quote_id,event_type,actor_user_id,metadata)
   VALUES(:tenantId,:quoteId,:event,:actor,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,quoteId,event:complete?"replacement_inventory_issued":"replacement_inventory_issue_exception",actor:actorId,metadata:JSON.stringify({fulfilmentId:claim.id,outcomes})},transaction:tx});
 });
 return {fulfilmentId:claim.id,status:complete?"inventory_issued":"manual_review",items:outcomes};
}
export async function getOrderExchangeReplacementFulfilment(tenantId:string,storeId:string,quoteId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT f.id,f.status,f.shipping_address_snapshot AS \"shippingAddress\",f.carrier_code AS \"carrierCode\",f.tracking_code AS \"trackingCode\",f.dispatched_at AS \"dispatchedAt\",f.note,f.inventory_issued_at AS \"inventoryIssuedAt\",f.created_at AS \"createdAt\",s.id AS \"carrierShipmentId\",s.status AS \"carrierShipmentStatus\",s.provider_shipment_id AS \"providerShipmentId\",s.tracking_code AS \"providerTrackingCode\" FROM commerce.order_exchange_replacement_fulfilments f LEFT JOIN delivery.carrier_shipments s ON s.exchange_fulfilment_id=f.id AND s.tenant_id=f.tenant_id AND s.store_id=f.store_id WHERE f.tenant_id=:tenantId AND f.store_id=:storeId AND f.quote_id=:quoteId",
   {replacements:{tenantId,storeId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)return null;
  const lines=await sequelize.query<any>("SELECT replacement_line_id AS \"replacementLineId\",variant_id AS \"variantId\",quantity::text AS quantity,sku,product_name AS \"productName\",status,stock_movement_id AS \"stockMovementId\",last_error AS \"lastError\" FROM commerce.order_exchange_replacement_fulfilment_lines WHERE tenant_id=:tenantId AND fulfilment_id=:id ORDER BY created_at",
   {replacements:{tenantId,id:rows[0].id},type:QueryTypes.SELECT,transaction:tx});
  return {...rows[0],lines};
 });
}

export async function assignOrderExchangeReplacementTracking(tenantId:string,storeId:string,actorId:string,quoteId:string,input:{carrierCode:string;trackingCode:string;note:string}){
 const carrierCode=input.carrierCode.trim().toLowerCase(),trackingCode=input.trackingCode.trim();
 if(!/^[a-z0-9][a-z0-9_-]{1,39}$/.test(carrierCode)||trackingCode.length<4||trackingCode.length>120||input.note.trim().length<5)fail("EXCHANGE_TRACKING_METADATA_INVALID",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,status,carrier_code AS \"carrierCode\",tracking_code AS \"trackingCode\" FROM commerce.order_exchange_replacement_fulfilments WHERE tenant_id=:tenantId AND store_id=:storeId AND quote_id=:quoteId FOR UPDATE",
   {replacements:{tenantId,storeId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("EXCHANGE_REPLACEMENT_FULFILMENT_NOT_FOUND",404);
  if(rows[0].status!=="inventory_issued"&&rows[0].status!=="shipped")fail("EXCHANGE_REPLACEMENT_NOT_READY_FOR_CARRIER",409);
  if(rows[0].trackingCode&&rows[0].trackingCode!==trackingCode)fail("EXCHANGE_TRACKING_ALREADY_ASSIGNED",409);
  await sequelize.query("UPDATE commerce.order_exchange_replacement_fulfilments SET carrier_code=:carrier,tracking_code=:tracking,status='shipped',dispatched_at=COALESCE(dispatched_at,now()),updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:rows[0].id,carrier:carrierCode,tracking:trackingCode},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_events(tenant_id,fulfilment_id,event_type,from_status,to_status,carrier_code,tracking_code,note)
   VALUES(:tenantId,:id,'tracking_assigned',:from,'shipped',:carrier,:tracking,:note)`,
   {replacements:{tenantId,id:rows[0].id,from:rows[0].status,carrier:carrierCode,tracking:trackingCode,note:input.note.trim()},transaction:tx});
  return {fulfilmentId:rows[0].id,status:"shipped",carrierCode,trackingCode};
 });
}

export async function issueExchangeReplacementDeliveryProofOtp(tenantId:string,userId:string,quoteId:string){
 const secret=process.env.DELIVERY_OTP_HASH_SECRET;if(!secret)fail("DELIVERY_OTP_HASH_SECRET_NOT_CONFIGURED",503);
 let cfg:any={};try{cfg=JSON.parse(process.env.DELIVERY_OTP_SMS_ADAPTER_JSON??"{}");}catch{fail("DELIVERY_OTP_SMS_CONFIGURATION_INVALID",503);}
 const adapter=cfg[tenantId];if(!adapter?.endpoint||!adapter?.apiKey||!String(adapter.endpoint).startsWith("https://"))fail("DELIVERY_OTP_SMS_PROVIDER_NOT_CONFIGURED",503);
 const code=String(randomInt(0,1000000)).padStart(6,"0"),digest=createHmac("sha256",secret).update(tenantId+":"+quoteId+":"+code).digest("hex");
 const challenge=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT f.id,f.status,f.shipping_address_snapshot AS address,c.user_id AS "customerUserId"
   FROM commerce.order_exchange_replacement_fulfilments f JOIN commerce.order_exchange_quotes q ON q.id=f.quote_id AND q.tenant_id=f.tenant_id
   JOIN commerce.customers c ON c.id=q.customer_id AND c.tenant_id=q.tenant_id
   WHERE f.tenant_id=:tenantId AND q.id=:quoteId FOR UPDATE OF f,q`,
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length||rows[0].customerUserId!==userId)fail("EXCHANGE_REPLACEMENT_FULFILMENT_NOT_FOUND",404);
  if(rows[0].status!=="awaiting_recipient_proof")fail("EXCHANGE_DELIVERY_PROOF_NOT_AWAITED",409);
  const phone=String(rows[0].address?.phone??rows[0].address?.recipientPhone??"").trim();if(phone.length<7)fail("EXCHANGE_RECIPIENT_PHONE_MISSING",422);
  const quota=await sequelize.query<any>("SELECT count(*)::int AS n,EXTRACT(EPOCH FROM(now()-max(created_at)))::int AS elapsed FROM commerce.order_exchange_replacement_proof_challenges WHERE tenant_id=:tenantId AND fulfilment_id=:id AND created_at>=now()-interval '1 hour'",
   {replacements:{tenantId,id:rows[0].id},type:QueryTypes.SELECT,transaction:tx});
  if(Number(quota[0]?.n??0)>=5)fail("EXCHANGE_DELIVERY_OTP_HOURLY_LIMIT",429);
  if(quota[0]?.elapsed!=null&&Number(quota[0].elapsed)<60)fail("EXCHANGE_DELIVERY_OTP_COOLDOWN",429);
  await sequelize.query("UPDATE commerce.order_exchange_replacement_proof_challenges SET status='expired',updated_at=now() WHERE tenant_id=:tenantId AND fulfilment_id=:id AND status IN ('sent','sending')",
   {replacements:{tenantId,id:rows[0].id},transaction:tx});
  const inserted=await sequelize.query<any>(`INSERT INTO commerce.order_exchange_replacement_proof_challenges
   (tenant_id,fulfilment_id,code_hash,status,expires_at) VALUES(:tenantId,:id,:hash,'sending',now()+interval '5 minutes') RETURNING id`,
   {replacements:{tenantId,id:rows[0].id,hash:digest},type:QueryTypes.SELECT,transaction:tx});
  return {id:inserted[0].id,fulfilmentId:rows[0].id,phone};
 });
 try{const response=await fetch(adapter.endpoint,{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+adapter.apiKey},
  body:JSON.stringify({to:challenge.phone,template:"delivery-proof-otp",variables:{code,minutes:5}}),signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw new Error("SMS_PROVIDER_HTTP_"+response.status);
 }catch{await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE commerce.order_exchange_replacement_proof_challenges SET status='failed',updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='sending'",
  {replacements:{tenantId,id:challenge.id},transaction:tx}));fail("EXCHANGE_DELIVERY_OTP_SEND_FAILED",502);}
 await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE commerce.order_exchange_replacement_proof_challenges SET status='sent',sent_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='sending'",
  {replacements:{tenantId,id:challenge.id},transaction:tx}));
 return {challengeId:challenge.id,expiresInSeconds:300,recipientPhoneMasked:challenge.phone.replace(/.(?=.{4})/g,"*")};
}

function parseExchangeDeliveryPhoto(value:string){
 const m=/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(value);
 if(!m)fail("EXCHANGE_DELIVERY_PHOTO_INVALID_FORMAT",400);
 const bytes=Buffer.from(m![2],"base64");
 if(!bytes.length||bytes.length>614400)fail("EXCHANGE_DELIVERY_PHOTO_SIZE_LIMIT_EXCEEDED",413);
 const jpeg=bytes.length>=3&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
 const png=bytes.length>=8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 if((m![1]==="jpeg"&&!jpeg)||(m![1]==="png"&&!png))fail("EXCHANGE_DELIVERY_PHOTO_CONTENT_MISMATCH",400);
 return {mime:m![1]==="jpeg"?"image/jpeg":"image/png",bytes,sha256:createHash("sha256").update(bytes).digest("hex")};
}

export async function submitExchangeReplacementDeliveryProof(tenantId:string,userId:string,quoteId:string,input:{challengeId:string;recipientName:string;signatureText:string;otpCode:string;photoDataUrl?:string|null}){
 if(!/^\d{6}$/.test(input.otpCode)||input.recipientName.trim().length<2||input.signatureText.trim().length<3)fail("EXCHANGE_DELIVERY_PROOF_INPUT_INVALID",400);
 const secret=process.env.DELIVERY_OTP_HASH_SECRET;if(!secret)fail("DELIVERY_OTP_HASH_SECRET_NOT_CONFIGURED",503);
 const photo=input.photoDataUrl?parseExchangeDeliveryPhoto(input.photoDataUrl):null;
 const result=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT f.id,f.status,c.user_id AS "customerUserId",q.id AS "quoteId"
   FROM commerce.order_exchange_replacement_fulfilments f JOIN commerce.order_exchange_quotes q ON q.id=f.quote_id AND q.tenant_id=f.tenant_id
   JOIN commerce.customers c ON c.id=q.customer_id AND c.tenant_id=q.tenant_id
   WHERE f.tenant_id=:tenantId AND q.id=:quoteId FOR UPDATE OF f,q`,
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length||rows[0].customerUserId!==userId)fail("EXCHANGE_REPLACEMENT_FULFILMENT_NOT_FOUND",404);
  if(rows[0].status==="delivered")return {delivered:true,replayed:true,fulfilmentId:rows[0].id};
  if(rows[0].status!=="awaiting_recipient_proof")fail("EXCHANGE_DELIVERY_PROOF_NOT_AWAITED",409);
  const challenges=await sequelize.query<any>("SELECT id,code_hash,status,expires_at,attempts FROM commerce.order_exchange_replacement_proof_challenges WHERE tenant_id=:tenantId AND fulfilment_id=:id AND id=:challengeId FOR UPDATE",
   {replacements:{tenantId,id:rows[0].id,challengeId:input.challengeId},type:QueryTypes.SELECT,transaction:tx});
  if(!challenges.length||challenges[0].status!=="sent"||new Date(challenges[0].expires_at).getTime()<=Date.now())fail("EXCHANGE_DELIVERY_OTP_INVALID_OR_EXPIRED",400);
  const expected=Buffer.from(String(challenges[0].code_hash),"hex"),actual=createHmac("sha256",secret).update(tenantId+":"+quoteId+":"+input.otpCode).digest();
  if(expected.length!==actual.length||!timingSafeEqual(expected,actual)){
   const attempts=Number(challenges[0].attempts)+1;
   await sequelize.query("UPDATE commerce.order_exchange_replacement_proof_challenges SET attempts=:attempts,status=CASE WHEN :attempts>=5 THEN 'locked' ELSE status END,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:input.challengeId,attempts},transaction:tx});
   return {invalid:true,attemptsRemaining:Math.max(0,5-attempts)};
  }
  await sequelize.query("UPDATE commerce.order_exchange_replacement_proof_challenges SET status='consumed',consumed_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:input.challengeId},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_delivery_proofs(tenant_id,fulfilment_id,challenge_id,recipient_name,signature_text,verified_at)
   VALUES(:tenantId,:fulfilmentId,:challengeId,:name,:signature,now())`,
   {replacements:{tenantId,fulfilmentId:rows[0].id,challengeId:input.challengeId,name:input.recipientName.trim(),signature:input.signatureText.trim(),mime:photo?.mime??null,photo:photo?.bytes??null,sha:photo?.sha256??null},transaction:tx});
  await sequelize.query("UPDATE commerce.order_exchange_replacement_fulfilments SET status='delivered',delivered_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='awaiting_recipient_proof'",
   {replacements:{tenantId,id:rows[0].id},transaction:tx});
  await sequelize.query("UPDATE commerce.order_exchange_quotes SET status='fulfilled',updated_at=now() WHERE tenant_id=:tenantId AND id=:quoteId AND status='inspection_complete'",
   {replacements:{tenantId,quoteId},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_exchange_replacement_fulfilment_events(tenant_id,fulfilment_id,event_type,from_status,to_status,note)
   VALUES(:tenantId,:id,'recipient_proof_verified','awaiting_recipient_proof','delivered','Customer OTP and signature verified')`,
   {replacements:{tenantId,id:rows[0].id},transaction:tx});
  return {delivered:true,replayed:false,fulfilmentId:rows[0].id};
 });
 if(result.invalid)fail("EXCHANGE_DELIVERY_OTP_INVALID",400);
 return result;
}

export async function getExchangeReplacementDeliveryProofPhoto(tenantId:string,userId:string,quoteId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT p.photo_mime AS "mimeType",p.photo_bytes AS bytes,p.photo_sha256 AS sha256
   FROM commerce.order_exchange_replacement_delivery_proofs p
   JOIN commerce.order_exchange_replacement_fulfilments f ON f.id=p.fulfilment_id AND f.tenant_id=p.tenant_id
   JOIN commerce.order_exchange_quotes q ON q.id=f.quote_id AND q.tenant_id=f.tenant_id
   JOIN commerce.customers c ON c.id=q.customer_id AND c.tenant_id=q.tenant_id
   WHERE p.tenant_id=:tenantId AND q.id=:quoteId AND c.user_id=:userId AND p.photo_bytes IS NOT NULL`,
   {replacements:{tenantId,quoteId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("EXCHANGE_DELIVERY_PROOF_PHOTO_NOT_FOUND",404);
  const bytes=Buffer.from(rows[0].bytes);if(createHash("sha256").update(bytes).digest("hex")!==String(rows[0].sha256))fail("EXCHANGE_DELIVERY_PROOF_PHOTO_INTEGRITY_MISMATCH",409);
  return {...rows[0],bytes};
 });
}

export async function getCustomerOrderExchangeFulfilmentStatus(tenantId:string,userId:string,orderId:string,quoteId:string,storeId?:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT q.id AS "quoteId",q.status AS "quoteStatus",f.id AS "fulfilmentId",
   f.status AS "fulfilmentStatus",f.carrier_code AS "carrierCode",f.tracking_code AS "trackingCode",
   f.carrier_status AS "carrierStatus",f.dispatched_at AS "dispatchedAt",f.delivered_at AS "deliveredAt",
   p.recipient_name AS "recipientName",p.verified_at AS "proofVerifiedAt",
   cs.status AS "carrierShipmentStatus",cs.provider_shipment_id AS "providerShipmentId",
   COALESCE(lines.total_lines,0)::int AS "replacementLineCount",
   COALESCE(lines.issued_lines,0)::int AS "issuedLineCount",
   COALESCE(lines.failed_lines,0)::int AS "failedLineCount"
   FROM commerce.order_exchange_quotes q
   JOIN commerce.orders o ON o.id=q.order_id AND o.tenant_id=q.tenant_id
   JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   LEFT JOIN commerce.order_exchange_replacement_fulfilments f ON f.quote_id=q.id AND f.tenant_id=q.tenant_id
   LEFT JOIN commerce.order_exchange_replacement_delivery_proofs p ON p.fulfilment_id=f.id AND p.tenant_id=f.tenant_id
   LEFT JOIN LATERAL(SELECT s.status,s.provider_shipment_id FROM delivery.carrier_shipments s
    WHERE s.tenant_id=q.tenant_id AND s.exchange_fulfilment_id=f.id ORDER BY s.created_at DESC,s.id DESC LIMIT 1) cs ON true
   LEFT JOIN LATERAL(SELECT count(*) AS total_lines,count(*) FILTER(WHERE l.status='issued') AS issued_lines,
    count(*) FILTER(WHERE l.status='failed') AS failed_lines
    FROM commerce.order_exchange_replacement_fulfilment_lines l WHERE l.tenant_id=f.tenant_id AND l.fulfilment_id=f.id) lines ON true
   WHERE q.tenant_id=:tenantId AND q.id=:quoteId AND q.order_id=:orderId AND c.user_id=:userId
    AND (:storeId IS NULL OR q.store_id=:storeId)`,
   {replacements:{tenantId,userId,orderId,quoteId,storeId:storeId??null},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("ORDER_EXCHANGE_FULFILMENT_NOT_FOUND",404);
  return rows[0];
 });
}

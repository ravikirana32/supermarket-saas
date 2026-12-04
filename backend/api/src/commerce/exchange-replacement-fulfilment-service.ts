import {QueryTypes} from "sequelize";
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
  const rows=await sequelize.query<any>("SELECT id,status,shipping_address_snapshot AS \"shippingAddress\",note,inventory_issued_at AS \"inventoryIssuedAt\",created_at AS \"createdAt\" FROM commerce.order_exchange_replacement_fulfilments WHERE tenant_id=:tenantId AND store_id=:storeId AND quote_id=:quoteId",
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

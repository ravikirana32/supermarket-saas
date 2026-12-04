import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {receiveStock} from "../inventory/service.js";

const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode})};
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const quantityPattern=/^\d{1,12}(\.\d{1,3})?$/;
const quantityMilli=(value:string)=>{const [whole,fraction=""]=value.split(".");return BigInt(whole)*1000n+BigInt((fraction+"000").slice(0,3));};

export async function listReturnInspectionLines(tenantId:string,storeId:string,requestId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`
  SELECT ol.id AS "orderLineId",ol.line_number AS "lineNumber",ol.variant_id AS "variantId",
   ol.sku,ol.product_name AS "productName",ol.quantity::text AS "orderedQuantity",s.quantity::text AS "requestedQuantity",
   GREATEST(s.quantity-COALESCE(SUM(rl.quantity) FILTER(WHERE rl.status IN ('processing','restocked','disposed')),0),0)::text AS "remainingQuantity",
   COALESCE(json_agg(json_build_object('id',rl.id,'quantity',rl.quantity::text,'disposition',rl.disposition,
    'status',rl.status,'warehouseId',rl.warehouse_id,'locationId',rl.location_id,'batchId',rl.batch_id,
    'stockMovementId',rl.stock_movement_id,'note',rl.note,'createdAt',rl.created_at))
    FILTER(WHERE rl.id IS NOT NULL),'[]'::json) AS inspections
  FROM commerce.order_cancellation_requests r
  JOIN commerce.orders o ON o.id=r.order_id AND o.tenant_id=r.tenant_id
  JOIN commerce.order_return_requested_lines s ON s.tenant_id=r.tenant_id AND s.request_id=r.id
  JOIN commerce.order_lines ol ON ol.id=s.order_line_id AND ol.tenant_id=s.tenant_id
  LEFT JOIN commerce.order_return_lines rl ON rl.tenant_id=r.tenant_id AND rl.request_id=r.id AND rl.order_line_id=ol.id
  WHERE r.tenant_id=:tenantId AND r.store_id=:storeId AND r.id=:requestId AND r.request_type='return'
  GROUP BY ol.id,ol.line_number,ol.variant_id,ol.sku,ol.product_name,ol.quantity,s.quantity
  ORDER BY ol.line_number`,
  {replacements:{tenantId,storeId,requestId},type:QueryTypes.SELECT,transaction:tx}));
}

export async function inspectOrderReturnLine(tenantId:string,storeId:string,actorId:string,requestId:string,input:{
 orderLineId:string;quantity:string;disposition:"restock"|"dispose";idempotencyKey:string;
 warehouseId?:string|null;locationId?:string|null;batchId?:string|null;note:string;
}){
 if(!quantityPattern.test(input.quantity)||Number(input.quantity)<=0)fail("INVALID_RETURN_QUANTITY",400);
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))fail("INVALID_RETURN_IDEMPOTENCY_KEY",400);
 if(input.note.trim().length<5)fail("RETURN_INSPECTION_NOTE_REQUIRED",400);
 if(input.disposition==="restock"&&(!input.warehouseId||!input.locationId))fail("RETURN_RESTOCK_LOCATION_REQUIRED",400);
 if(input.disposition==="dispose"&&(input.warehouseId||input.locationId||input.batchId))fail("DISPOSAL_MUST_NOT_MUTATE_STOCK_LOCATION",400);
 const requestFingerprint=hash({requestId,orderLineId:input.orderLineId,quantity:input.quantity,
  disposition:input.disposition,warehouseId:input.warehouseId??null,locationId:input.locationId??null,
  batchId:input.batchId??null,note:input.note.trim()});
 const claim=await withTenantTransaction(tenantId,async tx=>{
  const requests=await sequelize.query<any>(`
   SELECT r.order_id AS "orderId",r.status,o.status AS "orderStatus"
   FROM commerce.order_cancellation_requests r
   JOIN commerce.orders o ON o.id=r.order_id AND o.tenant_id=r.tenant_id
   WHERE r.tenant_id=:tenantId AND r.store_id=:storeId AND r.id=:requestId
    AND r.request_type='return' FOR UPDATE OF r,o`,
   {replacements:{tenantId,storeId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!requests.length)fail("RETURN_REQUEST_NOT_FOUND",404);
  const request=requests[0];
  if(request.orderStatus!=="completed")fail("RETURN_REQUEST_REQUIRES_COMPLETED_ORDER");
  if(!["approved","refund_pending","manual_refund_review","refunded"].includes(request.status))
   fail("RETURN_REQUEST_NOT_APPROVED");
  const lines=await sequelize.query<any>(`SELECT ol.id,ol.variant_id AS "variantId",ol.quantity::text AS "orderedQuantity",s.quantity::text AS "requestedQuantity"
   FROM commerce.order_lines ol JOIN commerce.order_return_requested_lines s ON s.order_line_id=ol.id AND s.tenant_id=ol.tenant_id
   WHERE ol.tenant_id=:tenantId AND ol.order_id=:orderId AND ol.id=:lineId AND s.request_id=:requestId FOR UPDATE OF ol,s`,
   {replacements:{tenantId,orderId:request.orderId,requestId,lineId:input.orderLineId},type:QueryTypes.SELECT,transaction:tx});
  if(!lines.length)fail("RETURN_LINE_NOT_IN_APPROVED_SCOPE",404);
  await sequelize.query(`INSERT INTO commerce.order_return_lines
   (tenant_id,request_id,order_id,order_line_id,variant_id,quantity,disposition,status,idempotency_key,
    request_fingerprint,warehouse_id,location_id,batch_id,note,inspected_by)
   VALUES(:tenantId,:requestId,:orderId,:lineId,:variantId,:quantity,:disposition,'processing',:key,
    :fingerprint,:warehouseId,:locationId,:batchId,:note,:actorId)
   ON CONFLICT(tenant_id,idempotency_key) DO NOTHING`,
   {replacements:{tenantId,requestId,orderId:request.orderId,lineId:input.orderLineId,variantId:lines[0].variantId,
    quantity:input.quantity,disposition:input.disposition,key:input.idempotencyKey,fingerprint:requestFingerprint,
    warehouseId:input.warehouseId??null,locationId:input.locationId??null,batchId:input.batchId??null,
    note:input.note.trim(),actorId},transaction:tx});
  const records=await sequelize.query<any>(`SELECT id,status,request_fingerprint AS fingerprint,order_id AS "orderId",
   order_line_id AS "orderLineId",variant_id AS "variantId",quantity::text,disposition,
   warehouse_id AS "warehouseId",location_id AS "locationId",batch_id AS "batchId",
   stock_movement_id AS "stockMovementId"
   FROM commerce.order_return_lines WHERE tenant_id=:tenantId AND idempotency_key=:key FOR UPDATE`,
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  const row=records[0];
  if(!row||row.fingerprint!==requestFingerprint)fail("RETURN_IDEMPOTENCY_CONFLICT");
  if(row.status==="restocked"||row.status==="disposed")return {...row,replayed:true};
  const sums=await sequelize.query<any>(`SELECT COALESCE(SUM(quantity),0)::text AS accepted
   FROM commerce.order_return_lines WHERE tenant_id=:tenantId AND request_id=:requestId
    AND order_line_id=:lineId AND id<>:id AND status IN ('processing','restocked','disposed')`,
   {replacements:{tenantId,requestId,lineId:input.orderLineId,id:row.id},type:QueryTypes.SELECT,transaction:tx});
  if(quantityMilli(String(sums[0].accepted))+quantityMilli(input.quantity)>quantityMilli(String(lines[0].requestedQuantity)))fail("RETURN_QUANTITY_EXCEEDS_APPROVED_SCOPE",409);
  await sequelize.query(`UPDATE commerce.order_return_lines SET status='processing',updated_at=now()
   WHERE tenant_id=:tenantId AND id=:id AND status='failed'`,
   {replacements:{tenantId,id:row.id},transaction:tx});
  return {...row,replayed:false};
 });
 if(claim.replayed)return claim;
 try{
  let movement:any=null;
  if(input.disposition==="restock"){
   movement=await receiveStock(tenantId,{warehouseId:input.warehouseId!,locationId:input.locationId!,
    variantId:claim.variantId,batchId:input.batchId??null,quantity:input.quantity,
    idempotencyKey:`commerce-return-restock:${claim.id}`,referenceType:"commerce_return",
    referenceId:claim.id,notes:`Return inspection: ${input.note.trim()}`,actorUserId:actorId,reasonCode:"CUSTOMER_RETURN"});
  }
  const status=input.disposition==="restock"?"restocked":"disposed";
  return withTenantTransaction(tenantId,async tx=>{
   await sequelize.query(`UPDATE commerce.order_return_lines SET status=:status,stock_movement_id=:movementId,
    processed_at=now(),updated_at=now(),last_error=NULL WHERE tenant_id=:tenantId AND id=:id`,
    {replacements:{tenantId,id:claim.id,status,movementId:movement?.id??null},transaction:tx});
   return {id:claim.id,status,disposition:input.disposition,quantity:input.quantity,
    stockMovementId:movement?.id??null,replayed:Boolean(movement?.replayed)};
  });
 }catch(error:any){
  await withTenantTransaction(tenantId,tx=>sequelize.query(`UPDATE commerce.order_return_lines
   SET status='failed',last_error=:code,updated_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='processing'`,
   {replacements:{tenantId,id:claim.id,code:String(error?.message??"RETURN_INSPECTION_FAILED").slice(0,100)},transaction:tx}));
  throw error;
 }
}

import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {reserveStock,releaseReservation} from "../inventory/service.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
const fingerprint=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
export async function reserveOrderExchangeReplacementStock(tenantId:string,storeId:string,actorId:string,quoteId:string,input:{idempotencyKey:string;lines:Array<{replacementLineId:string;warehouseId:string;locationId:string}>}){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey)||!input.lines.length||input.lines.length>100)fail("EXCHANGE_REPLACEMENT_RESERVATION_INPUT_INVALID",400);
 if(new Set(input.lines.map(x=>x.replacementLineId)).size!==input.lines.length)fail("EXCHANGE_REPLACEMENT_RESERVATION_DUPLICATE_LINE",400);
 const claim=await withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:"exchange-replacement-reservation:"+tenantId+":"+quoteId},transaction:tx});
  const quotes=await sequelize.query<any>(`SELECT q.id,q.status,s.status AS "settlementStatus"
   FROM commerce.order_exchange_quotes q JOIN commerce.order_exchange_settlements s ON s.quote_id=q.id AND s.tenant_id=q.tenant_id
   WHERE q.tenant_id=:tenantId AND q.store_id=:storeId AND q.id=:quoteId FOR UPDATE OF q,s`,
   {replacements:{tenantId,storeId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!quotes.length)fail("ORDER_EXCHANGE_SETTLEMENT_NOT_FOUND",404);
  if(quotes[0].status!=="inspection_complete")fail("EXCHANGE_INSPECTION_NOT_COMPLETE",409);
  if(quotes[0].settlementStatus!=="settled")fail("EXCHANGE_PRICE_DIFFERENCE_NOT_SETTLED",409);
  const lines=await sequelize.query<any>(`SELECT id AS "replacementLineId",variant_id AS "variantId",quantity::text AS quantity
   FROM commerce.order_exchange_quote_replacement_lines WHERE tenant_id=:tenantId AND quote_id=:quoteId ORDER BY id`,
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(lines.length!==input.lines.length||lines.some((l:any)=>!input.lines.some(x=>x.replacementLineId===l.replacementLineId)))fail("EXCHANGE_REPLACEMENT_RESERVATION_SCOPE_MISMATCH",409);
  const requestFingerprint=fingerprint([...input.lines].sort((a,b)=>a.replacementLineId.localeCompare(b.replacementLineId)));
  const prior=await sequelize.query<any>("SELECT id,status,request_fingerprint AS fingerprint,idempotency_key AS key FROM commerce.order_exchange_replacement_reservation_requests WHERE tenant_id=:tenantId AND quote_id=:quoteId FOR UPDATE",
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].fingerprint!==requestFingerprint||prior[0].key!==input.idempotencyKey)fail("EXCHANGE_REPLACEMENT_RESERVATION_IDEMPOTENCY_CONFLICT",409);if(prior[0].status==="reserved")return {replayed:true,requestId:prior[0].id,lines};fail("EXCHANGE_REPLACEMENT_RESERVATION_IN_PROGRESS_OR_FAILED",409);}
  const req=await sequelize.query<any>(`INSERT INTO commerce.order_exchange_replacement_reservation_requests
   (tenant_id,quote_id,idempotency_key,request_fingerprint,status,created_by)
   VALUES(:tenantId,:quoteId,:key,:fingerprint,'processing',:actor) RETURNING id`,
   {replacements:{tenantId,quoteId,key:input.idempotencyKey,fingerprint:requestFingerprint,actor:actorId},type:QueryTypes.SELECT,transaction:tx});
  return {replayed:false,requestId:req[0].id,lines};
 });
 if(claim.replayed)return {requestId:claim.requestId,status:"reserved",replayed:true};
 const created:Array<{reservationId:string}>=[];
 try{
  for(const line of claim.lines){
   const choice=input.lines.find(x=>x.replacementLineId===line.replacementLineId)!;
   const result=await reserveStock(tenantId,{warehouseId:choice.warehouseId,locationId:choice.locationId,variantId:line.variantId,
    quantity:line.quantity,referenceType:"commerce_exchange",referenceId:quoteId,expiresAt:null,
    idempotencyKey:"exchange-replacement:"+quoteId+":"+line.replacementLineId});
   if(!result.id)fail("EXCHANGE_REPLACEMENT_RESERVATION_REPLAY_REQUIRES_RECONCILIATION",409);
   created.push({reservationId:result.id});
   await withTenantTransaction(tenantId,tx=>sequelize.query(`INSERT INTO commerce.order_exchange_replacement_reservations
    (tenant_id,request_id,replacement_line_id,stock_reservation_id,variant_id,warehouse_id,location_id,quantity,status)
    VALUES(:tenantId,:requestId,:lineId,:reservationId,:variantId,:warehouseId,:locationId,:quantity,'active')`,
    {replacements:{tenantId,requestId:claim.requestId,lineId:line.replacementLineId,reservationId:result.id,variantId:line.variantId,
     warehouseId:choice.warehouseId,locationId:choice.locationId,quantity:line.quantity},transaction:tx}));
  }
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE commerce.order_exchange_replacement_reservation_requests SET status='reserved',completed_at=now() WHERE tenant_id=:tenantId AND id=:id AND status='processing'",
   {replacements:{tenantId,id:claim.requestId},transaction:tx}));
  return {requestId:claim.requestId,status:"reserved",reservationCount:created.length,replayed:false};
 }catch(error:any){
  let compensationFailed=false;
  for(const item of [...created].reverse()){try{await releaseReservation(tenantId,{reservationId:item.reservationId,idempotencyKey:"exchange-replacement-release:"+item.reservationId,actorUserId:actorId});await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE commerce.order_exchange_replacement_reservations SET status='released' WHERE tenant_id=:tenantId AND request_id=:requestId AND stock_reservation_id=:reservationId",{replacements:{tenantId,requestId:claim.requestId,reservationId:item.reservationId},transaction:tx}));}catch{compensationFailed=true;}}
  await withTenantTransaction(tenantId,tx=>sequelize.query("UPDATE commerce.order_exchange_replacement_reservation_requests SET status=:status,last_error=:error,completed_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:claim.requestId,status:compensationFailed?"compensation_required":"failed",error:String(error?.message??"RESERVATION_FAILED").slice(0,200)},transaction:tx}));
  throw error;
 }
}
export async function listOrderExchangeReplacementReservations(tenantId:string,storeId:string,quoteId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT r.id,r.replacement_line_id AS "replacementLineId",r.variant_id AS "variantId",
  r.warehouse_id AS "warehouseId",r.location_id AS "locationId",r.quantity::text AS quantity,r.status,
  q.status AS "quoteStatus",s.status AS "settlementStatus",h.status AS "requestStatus"
  FROM commerce.order_exchange_replacement_reservations r JOIN commerce.order_exchange_replacement_reservation_requests h
   ON h.id=r.request_id AND h.tenant_id=r.tenant_id
  JOIN commerce.order_exchange_quotes q ON q.id=h.quote_id AND q.tenant_id=h.tenant_id
  JOIN commerce.order_exchange_settlements s ON s.quote_id=q.id AND s.tenant_id=q.tenant_id
  WHERE r.tenant_id=:tenantId AND q.store_id=:storeId AND q.id=:quoteId ORDER BY r.created_at`,
  {replacements:{tenantId,storeId,quoteId},type:QueryTypes.SELECT,transaction:tx}));
}

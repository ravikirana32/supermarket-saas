import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
const qtyPattern=/^\d{1,12}(\.\d{1,3})?$/;
const milli=(v:string)=>{if(!qtyPattern.test(v))fail("EXCHANGE_INSPECTION_QUANTITY_INVALID",400);const [w,f=""]=v.split(".");return BigInt(w)*1000n+BigInt((f+"000").slice(0,3));};
const canon=(v:string)=>{const n=milli(v);if(n<=0n)fail("EXCHANGE_INSPECTION_QUANTITY_INVALID",400);const w=n/1000n,f=(n%1000n).toString().padStart(3,"0").replace(/0+$/,"");return f?w+"."+f:w.toString();};
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
export async function listStoreOrderExchangeQuotes(tenantId:string,storeId:string,status="accepted"){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT q.id,q.order_id AS "orderId",o.order_number AS "orderNumber",
 q.customer_id AS "customerId",c.display_name AS "customerName",q.status,q.currency_code AS "currencyCode",
 q.returned_value_minor::text AS "returnedValueMinor",q.replacement_value_minor::text AS "replacementValueMinor",
 q.difference_minor::text AS "differenceMinor",q.settlement_type AS "settlementType",q.expires_at AS "expiresAt",
 q.accepted_at AS "acceptedAt",q.created_at AS "createdAt",
 (SELECT count(*)::int FROM commerce.order_exchange_inspection_lines i WHERE i.tenant_id=q.tenant_id AND i.quote_id=q.id) AS "inspectionLineCount",
 (SELECT id FROM commerce.order_exchange_inspection_completions x WHERE x.tenant_id=q.tenant_id AND x.quote_id=q.id) AS "inspectionCompletionId"
 FROM commerce.order_exchange_quotes q JOIN commerce.orders o ON o.id=q.order_id AND o.tenant_id=q.tenant_id
 JOIN commerce.customers c ON c.id=q.customer_id AND c.tenant_id=q.tenant_id
 WHERE q.tenant_id=:tenantId AND q.store_id=:storeId AND q.status=:status
 ORDER BY q.accepted_at NULLS LAST,q.created_at LIMIT 100`,
 {replacements:{tenantId,storeId,status},type:QueryTypes.SELECT,transaction:tx}));
}
export async function listStoreOrderExchangeInspectionLines(tenantId:string,storeId:string,quoteId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const quotes=await sequelize.query<any>(`SELECT id,status FROM commerce.order_exchange_quotes
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:quoteId`,
   {replacements:{tenantId,storeId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!quotes.length)fail("ORDER_EXCHANGE_QUOTE_NOT_FOUND",404);
  return sequelize.query<any>(`SELECT l.order_line_id AS "orderLineId",o.line_number AS "lineNumber",o.sku,o.product_name AS "productName",
   l.quantity::text AS "requestedQuantity",COALESCE(sum(i.quantity),0)::text AS "inspectedQuantity",
   GREATEST(l.quantity-COALESCE(sum(i.quantity),0),0)::text AS "remainingQuantity",
   COALESCE(jsonb_agg(jsonb_build_object('quantity',i.quantity::text,'disposition',i.disposition,'warehouseId',i.warehouse_id,'locationId',i.location_id,'batchId',i.batch_id,'note',i.note,'createdAt',i.created_at)
    ORDER BY i.created_at) FILTER(WHERE i.id IS NOT NULL),'[]'::jsonb) AS inspections
   FROM commerce.order_exchange_quote_return_lines l JOIN commerce.order_lines o ON o.id=l.order_line_id
   LEFT JOIN commerce.order_exchange_inspection_lines i ON i.tenant_id=l.tenant_id AND i.quote_id=l.quote_id AND i.order_line_id=l.order_line_id
   WHERE l.tenant_id=:tenantId AND l.quote_id=:quoteId GROUP BY l.order_line_id,o.line_number,o.sku,o.product_name,l.quantity
   ORDER BY o.line_number,o.id`,{replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
 });
}
export async function inspectOrderExchangeReturnLine(tenantId:string,storeId:string,actorId:string,quoteId:string,input:{
 orderLineId:string;quantity:string;disposition:"restock"|"dispose";idempotencyKey:string;warehouseId?:string|null;locationId?:string|null;batchId?:string|null;note:string;
}){
 const quantity=canon(input.quantity);
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey)||input.note.trim().length<5)fail("EXCHANGE_INSPECTION_METADATA_REQUIRED",400);\n if(input.disposition==="restock"&&(!input.warehouseId||!input.locationId))fail("EXCHANGE_INSPECTION_RESTOCK_LOCATION_REQUIRED",400);\n if(input.disposition==="dispose"&&(input.warehouseId||input.locationId||input.batchId))fail("EXCHANGE_INSPECTION_DISPOSE_LOCATION_FORBIDDEN",400);
 const fp=hash({quoteId,orderLineId:input.orderLineId,quantity,disposition:input.disposition,warehouseId:input.warehouseId??null,locationId:input.locationId??null,batchId:input.batchId??null,note:input.note.trim()});
 return withTenantTransaction(tenantId,async tx=>{
  const q=await sequelize.query<any>(`SELECT id,status FROM commerce.order_exchange_quotes WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:quoteId FOR UPDATE`,
   {replacements:{tenantId,storeId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!q.length)fail("ORDER_EXCHANGE_QUOTE_NOT_FOUND",404);
  if(q[0].status!=="accepted")fail("ORDER_EXCHANGE_INSPECTION_REQUIRES_ACCEPTED_QUOTE",409);
  const prior=await sequelize.query<any>(`SELECT id,request_fingerprint AS fingerprint FROM commerce.order_exchange_inspection_lines
   WHERE tenant_id=:tenantId AND idempotency_key=:key`,{replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].fingerprint!==fp)fail("EXCHANGE_INSPECTION_IDEMPOTENCY_CONFLICT",409);return {id:prior[0].id,replayed:true};}
  const lines=await sequelize.query<any>(`SELECT quantity::text AS quantity FROM commerce.order_exchange_quote_return_lines
   WHERE tenant_id=:tenantId AND quote_id=:quoteId AND order_line_id=:lineId`,
   {replacements:{tenantId,quoteId, lineId:input.orderLineId},type:QueryTypes.SELECT,transaction:tx});
  if(!lines.length)fail("EXCHANGE_INSPECTION_LINE_NOT_IN_QUOTE",404);
  const sums=await sequelize.query<any>(`SELECT COALESCE(sum(quantity),0)::text AS quantity FROM commerce.order_exchange_inspection_lines
   WHERE tenant_id=:tenantId AND quote_id=:quoteId AND order_line_id=:lineId`,
   {replacements:{tenantId,quoteId,lineId:input.orderLineId},type:QueryTypes.SELECT,transaction:tx});
  if(milli(String(sums[0].quantity))+milli(quantity)>milli(String(lines[0].quantity)))fail("EXCHANGE_INSPECTION_QUANTITY_EXCEEDS_REQUESTED",409);
  const rows=await sequelize.query<any>(`INSERT INTO commerce.order_exchange_inspection_lines
   (tenant_id,quote_id,order_line_id,quantity,disposition,idempotency_key,request_fingerprint,note,inspected_by)
   VALUES(:tenantId,:quoteId,:lineId,:quantity,:disposition,:key,:fp,:note,:actor) RETURNING id,quantity::text AS quantity,disposition`,
   {replacements:{tenantId,quoteId,lineId:input.orderLineId,quantity,disposition:input.disposition,warehouseId:input.warehouseId??null,locationId:input.locationId??null,batchId:input.batchId??null,key:input.idempotencyKey,fp,note:input.note.trim(),actor:actorId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_exchange_quote_events(tenant_id,quote_id,event_type,actor_user_id,metadata)
   VALUES(:tenantId,:quoteId,'inspection_line_recorded',:actor,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,quoteId,actor:actorId,metadata:JSON.stringify({inspectionLineId:rows[0].id,orderLineId:input.orderLineId,quantity,disposition:input.disposition})},transaction:tx});
  return {...rows[0],replayed:false};
 });
}
export async function completeOrderExchangeInspection(tenantId:string,storeId:string,actorId:string,quoteId:string,note:string){
 if(note.trim().length<8)fail("EXCHANGE_INSPECTION_COMPLETION_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const quotes=await sequelize.query<any>(`SELECT id,status FROM commerce.order_exchange_quotes
   WHERE tenant_id=:tenantId AND store_id=:storeId AND id=:quoteId FOR UPDATE`,
   {replacements:{tenantId,storeId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(!quotes.length)fail("ORDER_EXCHANGE_QUOTE_NOT_FOUND",404);
  if(quotes[0].status==="inspection_complete")return {quoteId,status:"inspection_complete",replayed:true};
  if(quotes[0].status!=="accepted")fail("ORDER_EXCHANGE_INSPECTION_REQUIRES_ACCEPTED_QUOTE",409);
  const requested=await sequelize.query<any>(`SELECT order_line_id AS "orderLineId",quantity::text AS quantity
   FROM commerce.order_exchange_quote_return_lines WHERE tenant_id=:tenantId AND quote_id=:quoteId`,
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  const inspected=await sequelize.query<any>(`SELECT order_line_id AS "orderLineId",COALESCE(sum(quantity),0)::text AS quantity,
   count(*)::int AS records FROM commerce.order_exchange_inspection_lines
   WHERE tenant_id=:tenantId AND quote_id=:quoteId GROUP BY order_line_id`,
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  for(const line of requested){const actual=inspected.find((x:any)=>x.orderLineId===line.orderLineId);if(!actual||milli(String(actual.quantity))!==milli(String(line.quantity)))fail("EXCHANGE_INSPECTION_QUANTITY_INCOMPLETE",409);}
  const snapshot={quoteId,requested,inspected,note:note.trim(),completedBy:actorId};
  const attestationHash=hash(snapshot);
  await sequelize.query(`INSERT INTO commerce.order_exchange_inspection_completions(tenant_id,quote_id,note,attestation_hash,completed_by)
   VALUES(:tenantId,:quoteId,:note,:hash,:actor)`,{replacements:{tenantId,quoteId,note:note.trim(),hash:attestationHash,actor:actorId},transaction:tx});
  await sequelize.query("UPDATE commerce.order_exchange_quotes SET status='inspection_complete',updated_at=now() WHERE tenant_id=:tenantId AND id=:quoteId",
   {replacements:{tenantId,quoteId},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_exchange_quote_events(tenant_id,quote_id,event_type,actor_user_id,metadata)
   VALUES(:tenantId,:quoteId,'inspection_completed',:actor,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,quoteId,actor:actorId,metadata:JSON.stringify({attestationHash})},transaction:tx});
  return {quoteId,status:"inspection_complete",attestationHash,replayed:false};
 });
}

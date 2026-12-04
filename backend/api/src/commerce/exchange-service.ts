import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {quotePrice} from "../pricing/service.js";
import {calculateCumulativeReturnValueMinor} from "./return-value-contract.js";

const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
const quantityPattern=/^\d{1,12}(\.\d{1,3})?$/;
const quantityMilli=(value:string)=>{if(!quantityPattern.test(value))fail("EXCHANGE_QUANTITY_INVALID",400);const [whole,fraction=""]=value.split(".");return BigInt(whole)*1000n+BigInt((fraction+"000").slice(0,3));};
const canonicalQuantity=(value:string)=>{const milli=quantityMilli(value);if(milli<=0n)fail("EXCHANGE_QUANTITY_INVALID",400);const whole=milli/1000n,fraction=(milli%1000n).toString().padStart(3,"0").replace(/0+$/,"");return fraction?whole.toString()+"."+fraction:whole.toString();};
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const quantityFromMilli=(value:bigint)=>{const whole=value/1000n,fraction=(value%1000n).toString().padStart(3,"0").replace(/0+$/,"");return fraction?whole.toString()+"."+fraction:whole.toString();};

export async function createOrderExchangeQuote(tenantId:string,userId:string,orderId:string,input:{
 idempotencyKey:string;reason:string;returnLines:Array<{orderLineId:string;quantity:string}>;
 replacementLines:Array<{variantId:string;quantity:string}>;
},storeId?:string){
 if(input.reason.trim().length<5||input.idempotencyKey.trim().length<12)fail("EXCHANGE_QUOTE_INPUT_INVALID",400);
 if(!input.returnLines.length||input.returnLines.length>100||!input.replacementLines.length||input.replacementLines.length>100)fail("EXCHANGE_QUOTE_LINES_REQUIRED",400);
 const returnLines=input.returnLines.map(x=>({orderLineId:x.orderLineId,quantity:canonicalQuantity(x.quantity)})).sort((a,b)=>a.orderLineId.localeCompare(b.orderLineId));
 const replacementLines=input.replacementLines.map(x=>({variantId:x.variantId,quantity:canonicalQuantity(x.quantity)})).sort((a,b)=>a.variantId.localeCompare(b.variantId));
 if(new Set(returnLines.map(x=>x.orderLineId)).size!==returnLines.length||new Set(replacementLines.map(x=>x.variantId)).size!==replacementLines.length)fail("EXCHANGE_QUOTE_DUPLICATE_LINE",400);
 const fingerprint=hash({orderId,reason:input.reason.trim(),returnLines,replacementLines});
 const orderRows=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT o.id,o.store_id AS "storeId",o.customer_id AS "customerId",o.status,o.payment_status AS "paymentStatus",
  o.currency_code AS "currencyCode",o.address_snapshot,o.fulfilment_method AS "fulfilmentMethod"
  FROM commerce.orders o JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
  WHERE o.tenant_id=:tenantId AND o.id=:orderId AND c.user_id=:userId AND (:storeId IS NULL OR o.store_id=:storeId)`,
  {replacements:{tenantId,orderId,userId,storeId:storeId??null},type:QueryTypes.SELECT,transaction:tx}));
 if(!orderRows.length)fail("EXCHANGE_ORDER_NOT_FOUND",404);
 const order=orderRows[0];
 if(order.status!=="completed"||order.paymentStatus!=="paid")fail("EXCHANGE_REQUIRES_COMPLETED_PAID_ORDER",409);
 const existing=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,request_fingerprint AS fingerprint,status,expires_at AS "expiresAt",
  currency_code AS "currencyCode",returned_value_minor::text AS "returnedValueMinor",replacement_value_minor::text AS "replacementValueMinor",
  difference_minor::text AS "differenceMinor",settlement_type AS "settlementType",quote_snapshot AS "quoteSnapshot"
  FROM commerce.order_exchange_quotes WHERE tenant_id=:tenantId AND idempotency_key=:key`,
  {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx}));
 if(existing.length){if(existing[0].fingerprint!==fingerprint)fail("EXCHANGE_QUOTE_IDEMPOTENCY_CONFLICT",409);return {...existing[0],replayed:true};}
 const lineIds=returnLines.map(x=>x.orderLineId);
 const activeReturnRequests=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT 1 FROM commerce.order_return_requested_lines s
  JOIN commerce.order_cancellation_requests r ON r.id=s.request_id AND r.tenant_id=s.tenant_id
  WHERE s.tenant_id=:tenantId AND s.order_id=:orderId AND s.order_line_id IN (:lineIds)
   AND r.request_type='return' AND r.status IN ('requested','approved','refund_pending','manual_refund_review') LIMIT 1`,
  {replacements:{tenantId,orderId,lineIds},type:QueryTypes.SELECT,transaction:tx}));
 const activeExchangeQuotes=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT 1 FROM commerce.order_exchange_quote_return_lines l
  JOIN commerce.order_exchange_quotes q ON q.id=l.quote_id AND q.tenant_id=l.tenant_id
  WHERE l.tenant_id=:tenantId AND q.order_id=:orderId AND l.order_line_id IN (:lineIds)
   AND (q.status='accepted' OR (q.status='quoted' AND q.expires_at>now())) LIMIT 1`,
  {replacements:{tenantId,orderId,lineIds},type:QueryTypes.SELECT,transaction:tx}));
 if(activeReturnRequests.length||activeExchangeQuotes.length)fail("EXCHANGE_RETURN_LINE_ALREADY_RESERVED",409);
 const originalLines=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT ol.id,ol.sku,ol.product_name AS "productName",
  ol.quantity::text AS "orderedQuantity",ol.total_minor::text AS "lineTotalMinor",
  COALESCE((SELECT sum(s.quantity)::text FROM commerce.order_return_requested_lines s
   JOIN commerce.order_cancellation_requests r ON r.id=s.request_id AND r.tenant_id=s.tenant_id
   WHERE s.tenant_id=ol.tenant_id AND s.order_id=ol.order_id AND s.order_line_id=ol.id AND r.request_type='return' AND r.status<>'rejected'), '0')
  AS "previousReturnedQuantity",
  COALESCE((SELECT sum(l.quantity)::text FROM commerce.order_exchange_quote_return_lines l
   JOIN commerce.order_exchange_quotes q ON q.id=l.quote_id AND q.tenant_id=l.tenant_id
   WHERE l.tenant_id=ol.tenant_id AND q.order_id=ol.order_id AND l.order_line_id=ol.id AND q.status IN ('accepted','fulfilled')), '0')
  AS "previousExchangeQuantity"
  FROM commerce.order_lines ol WHERE ol.tenant_id=:tenantId AND ol.order_id=:orderId AND ol.id IN (:lineIds)`,
  {replacements:{tenantId,orderId,lineIds},type:QueryTypes.SELECT,transaction:tx}));
 if(originalLines.length!==returnLines.length)fail("EXCHANGE_RETURN_LINE_NOT_IN_ORDER",400);
 const returnValueLines=returnLines.map(line=>{
  const original=originalLines.find((x:any)=>x.id===line.orderLineId);
  const previousMilli=quantityMilli(String(original.previousReturnedQuantity))+quantityMilli(String(original.previousExchangeQuantity));
  const returnValue=calculateCumulativeReturnValueMinor({lineTotalMinor:String(original.lineTotalMinor),orderedQuantity:String(original.orderedQuantity),
   previousReturnedQuantity:quantityFromMilli(previousMilli),
   requestedQuantity:line.quantity});
  if(BigInt(previous)+quantityMilli(line.quantity)>quantityMilli(String(original.orderedQuantity)))fail("EXCHANGE_RETURN_QUANTITY_EXCEEDS_REMAINING",409);
  return {...line,sku:original.sku,productName:original.productName,orderedQuantity:original.orderedQuantity,
   previousReturnedQuantity:original.previousReturnedQuantity,previousExchangeQuantity:original.previousExchangeQuantity,returnedValueMinor:returnValue};
 });
 let stateCode:any;
 const address=typeof order.address_snapshot==="string"?JSON.parse(order.address_snapshot):order.address_snapshot??{};
 stateCode=address.stateCode??address.state_code??null;
 if(!stateCode){
  const states=await withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT pricing.normalize_gst_state_code(state_code) AS "stateCode"
   FROM store.store_addresses WHERE tenant_id=:tenantId AND store_id=:storeId AND address_type='registered' ORDER BY created_at LIMIT 1`,
   {replacements:{tenantId,storeId:order.storeId},type:QueryTypes.SELECT,transaction:tx}));
  stateCode=states[0]?.stateCode;
 }
 if(!stateCode)fail("EXCHANGE_TAX_JURISDICTION_NOT_CONFIGURED",409);
 const replacementQuotes:any[]=[];
 for(const line of replacementLines){
  const quote=await quotePrice(tenantId,{variantId:line.variantId,quantity:line.quantity,channel:"ecommerce",storeId:order.storeId,stateCode});
  if(quote.currency_code!==order.currencyCode)fail("EXCHANGE_CURRENCY_MISMATCH",409);
  replacementQuotes.push({variantId:line.variantId,quantity:line.quantity,sku:quote.sku,productName:quote.product_name,
   unitPriceMinor:String(quote.selling_price_minor),taxableMinor:String(quote.taxable_minor),taxMinor:String(quote.tax_minor),
   totalMinor:String(quote.total_minor),currencyCode:quote.currency_code,taxSnapshot:{taxCode:quote.tax_code??null,cgstBps:quote.cgst_bps,sgstBps:quote.sgst_bps,igstBps:quote.igst_bps,cessBps:quote.cess_bps,
    cgstMinor:quote.cgst_minor,sgstMinor:quote.sgst_minor,igstMinor:quote.igst_minor,cessMinor:quote.cess_minor}});
 }
 const returnedValue=returnValueLines.reduce((sum,line)=>sum+BigInt(line.returnedValueMinor),0n);
 const replacementValue=replacementQuotes.reduce((sum,line)=>sum+BigInt(line.totalMinor),0n);
 const difference=replacementValue-returnedValue;
 const settlementType=difference===0n?"even":difference>0n?"customer_due":"customer_refund";
 const expiresAt=new Date(Date.now()+15*60_000).toISOString();
 const snapshot={version:1,orderId,storeId:order.storeId,currencyCode:order.currencyCode,stateCode,
  priceAsOf:new Date().toISOString().slice(0,10),reason:input.reason.trim(),returnLines:returnValueLines,replacementLines:replacementQuotes,
  returnedValueMinor:returnedValue.toString(),replacementValueMinor:replacementValue.toString(),differenceMinor:difference.toString(),settlementType};
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:"order-exchange-quote:"+tenantId+":"+input.idempotencyKey},transaction:tx});
  for(const line of returnLines)await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",
   {replacements:{key:"order-return-scope:"+tenantId+":"+orderId+":"+line.orderLineId},transaction:tx});
  const activeReturn=await sequelize.query<any>(`SELECT 1 FROM commerce.order_return_requested_lines s
   JOIN commerce.order_cancellation_requests r ON r.id=s.request_id AND r.tenant_id=s.tenant_id
   WHERE s.tenant_id=:tenantId AND s.order_id=:orderId AND s.order_line_id IN (:lineIds)
    AND r.request_type='return' AND r.status IN ('requested','approved','refund_pending','manual_refund_review') LIMIT 1`,
   {replacements:{tenantId,orderId,lineIds},type:QueryTypes.SELECT,transaction:tx});
  const activeQuotes=await sequelize.query<any>(`SELECT 1 FROM commerce.order_exchange_quote_return_lines l
   JOIN commerce.order_exchange_quotes q ON q.id=l.quote_id AND q.tenant_id=l.tenant_id
   WHERE l.tenant_id=:tenantId AND q.order_id=:orderId AND l.order_line_id IN (:lineIds)
    AND (q.status='accepted' OR (q.status='quoted' AND q.expires_at>now())) LIMIT 1`,
   {replacements:{tenantId,orderId,lineIds},type:QueryTypes.SELECT,transaction:tx});
  if(activeReturn.length||activeQuotes.length)fail("EXCHANGE_RETURN_LINE_ALREADY_RESERVED",409);
  const currentPrior=await sequelize.query<any>(`SELECT ol.id,ol.quantity::text AS "orderedQuantity",
   (COALESCE((SELECT sum(s.quantity) FROM commerce.order_return_requested_lines s
    JOIN commerce.order_cancellation_requests r ON r.id=s.request_id AND r.tenant_id=s.tenant_id
    WHERE s.tenant_id=ol.tenant_id AND s.order_id=ol.order_id AND s.order_line_id=ol.id AND r.request_type='return' AND r.status<>'rejected'),0)
    +COALESCE((SELECT sum(x.quantity) FROM commerce.order_exchange_quote_return_lines x
     JOIN commerce.order_exchange_quotes q ON q.id=x.quote_id AND q.tenant_id=x.tenant_id
     WHERE x.tenant_id=ol.tenant_id AND q.order_id=ol.order_id AND x.order_line_id=ol.id AND q.status IN ('accepted','fulfilled')),0))::text AS "previousQuantity"
   FROM commerce.order_lines ol WHERE ol.tenant_id=:tenantId AND ol.order_id=:orderId AND ol.id IN (:lineIds)`,
   {replacements:{tenantId,orderId,lineIds},type:QueryTypes.SELECT,transaction:tx});
  if(currentPrior.length!==returnLines.length)fail("EXCHANGE_RETURN_SCOPE_CHANGED",409);
  for(const line of returnLines){
   const current=currentPrior.find((x:any)=>x.id===line.orderLineId);
   const priorValue=quantityMilli(String(current.previousQuantity));
   const quoted=originalLines.find((x:any)=>x.id===line.orderLineId);
   const quotedPrior=quantityMilli(String(quoted.previousReturnedQuantity))+quantityMilli(String(quoted.previousExchangeQuantity));
   if(priorValue!==quotedPrior||priorValue+quantityMilli(line.quantity)>quantityMilli(String(current.orderedQuantity)))
    fail("EXCHANGE_RETURN_SCOPE_CHANGED",409);
  }
  const prior=await sequelize.query<any>("SELECT id,request_fingerprint AS fingerprint,status FROM commerce.order_exchange_quotes WHERE tenant_id=:tenantId AND idempotency_key=:key FOR UPDATE",
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].fingerprint!==fingerprint)fail("EXCHANGE_QUOTE_IDEMPOTENCY_CONFLICT",409);return {id:prior[0].id,status:prior[0].status,replayed:true};}
  const rows=await sequelize.query<any>(`INSERT INTO commerce.order_exchange_quotes
   (tenant_id,order_id,store_id,customer_id,idempotency_key,request_fingerprint,currency_code,returned_value_minor,
    replacement_value_minor,difference_minor,settlement_type,quote_snapshot,expires_at)
   VALUES(:tenantId,:orderId,:storeId,:customerId,:key,:fingerprint,:currency,:returned,:replacement,:difference,:settlement,
    CAST(:snapshot AS jsonb),:expiresAt)
   RETURNING id,status,expires_at AS "expiresAt",currency_code AS "currencyCode",returned_value_minor::text AS "returnedValueMinor",
    replacement_value_minor::text AS "replacementValueMinor",difference_minor::text AS "differenceMinor",settlement_type AS "settlementType"`,
   {replacements:{tenantId,orderId,storeId:order.storeId,customerId:order.customerId,key:input.idempotencyKey,fingerprint,
    currency:order.currencyCode,returned:returnedValue.toString(),replacement:replacementValue.toString(),difference:difference.toString(),
    settlement:settlementType,snapshot:JSON.stringify(snapshot),expiresAt},type:QueryTypes.SELECT,transaction:tx});
  const quote=rows[0];
  for(const line of returnValueLines)await sequelize.query(`INSERT INTO commerce.order_exchange_quote_return_lines
   (tenant_id,quote_id,order_line_id,quantity,returned_value_minor) VALUES(:tenantId,:quoteId,:lineId,:quantity,:value)`,
   {replacements:{tenantId,quoteId:quote.id,lineId:line.orderLineId,quantity:line.quantity,value:line.returnedValueMinor},transaction:tx});
  for(const line of replacementQuotes)await sequelize.query(`INSERT INTO commerce.order_exchange_quote_replacement_lines
   (tenant_id,quote_id,variant_id,quantity,sku,product_name,unit_price_minor,taxable_minor,tax_minor,total_minor,currency_code,tax_snapshot)
   VALUES(:tenantId,:quoteId,:variantId,:quantity,:sku,:name,:unit,:taxable,:tax,:total,:currency,CAST(:snapshot AS jsonb))`,
   {replacements:{tenantId,quoteId:quote.id,variantId:line.variantId,quantity:line.quantity,sku:line.sku,name:line.productName,
    unit:line.unitPriceMinor,taxable:line.taxableMinor,tax:line.taxMinor,total:line.totalMinor,currency:line.currencyCode,snapshot:JSON.stringify(line.taxSnapshot)},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_exchange_quote_events(tenant_id,quote_id,event_type,actor_user_id,metadata)
   VALUES(:tenantId,:quoteId,'quoted',:actor,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,quoteId:quote.id,actor:userId,metadata:JSON.stringify({settlementType,differenceMinor:difference.toString(),expiresAt})},transaction:tx});
  return {...quote,quoteSnapshot:snapshot,replayed:false};
 });
}

export async function acceptOrderExchangeQuote(tenantId:string,userId:string,orderId:string,quoteId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT q.id,q.status,q.expires_at AS "expiresAt",q.settlement_type AS "settlementType",
   q.difference_minor::text AS "differenceMinor",q.currency_code AS "currencyCode",o.status AS "orderStatus",o.payment_status AS "paymentStatus"
   FROM commerce.order_exchange_quotes q JOIN commerce.orders o ON o.id=q.order_id AND o.tenant_id=q.tenant_id
   JOIN commerce.customers c ON c.id=q.customer_id AND c.tenant_id=q.tenant_id
   WHERE q.tenant_id=:tenantId AND q.order_id=:orderId AND q.id=:quoteId AND c.user_id=:userId
   FOR UPDATE OF q,o`,
   {replacements:{tenantId,orderId,quoteId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("EXCHANGE_QUOTE_NOT_FOUND",404);
  const q=rows[0];
  if(q.status==="accepted"){
   const prior=await sequelize.query<any>(`SELECT id,status,settlement_type AS "settlementType",amount_minor::text AS "amountMinor",
    currency_code AS "currencyCode",provider_reference AS "providerReference"
    FROM commerce.order_exchange_settlements WHERE tenant_id=:tenantId AND quote_id=:quoteId`,
    {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
   if(!prior.length)fail("EXCHANGE_SETTLEMENT_INTENT_MISSING",500);
   return {id:q.id,status:"accepted",settlement:prior[0],replayed:true};
  }
  if(q.status!=="quoted")fail("EXCHANGE_QUOTE_NOT_ACCEPTABLE",409);
  if(new Date(q.expiresAt).getTime()<=Date.now()){
   await sequelize.query("UPDATE commerce.order_exchange_quotes SET status='expired',updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:quoteId},transaction:tx});
   await sequelize.query(`INSERT INTO commerce.order_exchange_quote_events(tenant_id,quote_id,event_type,metadata)
    VALUES(:tenantId,:id,'expired','{}'::jsonb)`,{replacements:{tenantId,id:quoteId},transaction:tx});
   return {id:q.id,status:"expired",expired:true};
  }
  if(q.orderStatus!=="completed"||q.paymentStatus!=="paid")fail("EXCHANGE_ORDER_NO_LONGER_ELIGIBLE",409);
  await sequelize.query("UPDATE commerce.order_exchange_quotes SET status='accepted',accepted_at=now(),updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:quoteId},transaction:tx});
  const difference=BigInt(q.differenceMinor),amount=difference<0n?-difference:difference;
  const settlementStatus=q.settlementType==="even"?"settled":q.settlementType==="customer_due"?"payment_due":"refund_due";
  const settlement=await sequelize.query<any>(`INSERT INTO commerce.order_exchange_settlements
   (tenant_id,quote_id,settlement_type,amount_minor,currency_code,status,idempotency_key,settled_at)
   VALUES(:tenantId,:quoteId,:type,:amount,:currency,:status,:key,CASE WHEN :status='settled' THEN now() ELSE NULL END)
   RETURNING id,status,settlement_type AS "settlementType",amount_minor::text AS "amountMinor",currency_code AS "currencyCode"`,
   {replacements:{tenantId,quoteId,type:q.settlementType,amount:amount.toString(),currency:q.currencyCode,status:settlementStatus,key:"exchange-settlement:"+quoteId},
    type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_exchange_quote_events(tenant_id,quote_id,event_type,actor_user_id,metadata)
   VALUES(:tenantId,:quoteId,'accepted',:actor,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,quoteId,actor:userId,metadata:JSON.stringify({settlementType:q.settlementType,amountMinor:amount.toString(),settlementId:settlement[0].id})},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_exchange_settlement_events(tenant_id,settlement_id,event_type,actor_user_id,metadata)
   VALUES(:tenantId,:settlementId,'settlement_created',:actor,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,settlementId:settlement[0].id,actor:userId,metadata:JSON.stringify({quoteId,settlementStatus})},transaction:tx});
  return {id:q.id,status:"accepted",settlement:settlement[0],replayed:false};
 });
}
export async function cancelOrderExchangeQuote(tenantId:string,userId:string,orderId:string,quoteId:string,note:string){
 if(note.trim().length<5)fail("EXCHANGE_QUOTE_CANCELLATION_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT q.id,q.status FROM commerce.order_exchange_quotes q
   JOIN commerce.customers c ON c.id=q.customer_id AND c.tenant_id=q.tenant_id
   WHERE q.tenant_id=:tenantId AND q.order_id=:orderId AND q.id=:quoteId AND c.user_id=:userId FOR UPDATE OF q`,
   {replacements:{tenantId,orderId,quoteId,userId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("EXCHANGE_QUOTE_NOT_FOUND",404);
  if(rows[0].status==="cancelled")return {id:quoteId,status:"cancelled",replayed:true};
  if(!["quoted","accepted"].includes(String(rows[0].status)))fail("EXCHANGE_QUOTE_NOT_CANCELLABLE",409);
  const inspection=await sequelize.query<any>("SELECT 1 FROM commerce.order_exchange_inspection_lines WHERE tenant_id=:tenantId AND quote_id=:quoteId LIMIT 1",
   {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
  if(inspection.length)fail("EXCHANGE_INSPECTION_ALREADY_STARTED",409);
  if(rows[0].status==="accepted"){
   const settlement=await sequelize.query<any>("SELECT id,status FROM commerce.order_exchange_settlements WHERE tenant_id=:tenantId AND quote_id=:quoteId FOR UPDATE",
    {replacements:{tenantId,quoteId},type:QueryTypes.SELECT,transaction:tx});
   if(!settlement.length||!["payment_due","refund_due"].includes(String(settlement[0].status)))fail("EXCHANGE_SETTLEMENT_ALREADY_STARTED",409);
   await sequelize.query("UPDATE commerce.order_exchange_settlements SET status='cancelled',last_error='quote_cancelled',updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
    {replacements:{tenantId,id:settlement[0].id},transaction:tx});
   await sequelize.query(`INSERT INTO commerce.order_exchange_settlement_events(tenant_id,settlement_id,event_type,actor_user_id,metadata)
    VALUES(:tenantId,:id,'cancelled',:actor,CAST(:metadata AS jsonb))`,
    {replacements:{tenantId,id:settlement[0].id,actor:userId,metadata:JSON.stringify({quoteId,note:note.trim()})},transaction:tx});
  }
  await sequelize.query("UPDATE commerce.order_exchange_quotes SET status='cancelled',updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id:quoteId},transaction:tx});
  await sequelize.query(`INSERT INTO commerce.order_exchange_quote_events(tenant_id,quote_id,event_type,actor_user_id,metadata)
   VALUES(:tenantId,:id,'cancelled',:actor,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,id:quoteId,actor:userId,metadata:JSON.stringify({note:note.trim()})},transaction:tx});
  return {id:quoteId,status:"cancelled",replayed:false};
 });
}
export async function listCustomerOrderExchangeQuotes(tenantId:string,userId:string,orderId:string,storeId?:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT q.id,q.status,q.currency_code AS "currencyCode",
  q.returned_value_minor::text AS "returnedValueMinor",q.replacement_value_minor::text AS "replacementValueMinor",
  q.difference_minor::text AS "differenceMinor",q.settlement_type AS "settlementType",q.expires_at AS "expiresAt",
  q.accepted_at AS "acceptedAt",q.created_at AS "createdAt",q.quote_snapshot->>'reason' AS reason,
  st.id AS "settlementId",st.status AS "settlementStatus",st.amount_minor::text AS "settlementAmountMinor",
  (SELECT COALESCE(jsonb_agg(jsonb_build_object('orderLineId',l.order_line_id,'quantity',l.quantity::text,'returnedValueMinor',l.returned_value_minor::text,'sku',ol.sku,'productName',ol.product_name,'lineNumber',ol.line_number) ORDER BY ol.line_number,ol.id),'[]'::jsonb)
   FROM commerce.order_exchange_quote_return_lines l JOIN commerce.order_lines ol ON ol.id=l.order_line_id AND ol.tenant_id=l.tenant_id WHERE l.tenant_id=q.tenant_id AND l.quote_id=q.id) AS "returnLines",
  (SELECT COALESCE(jsonb_agg(jsonb_build_object('variantId',l.variant_id,'quantity',l.quantity::text,'sku',l.sku,'productName',l.product_name,'totalMinor',l.total_minor::text)),'[]'::jsonb)
   FROM commerce.order_exchange_quote_replacement_lines l WHERE l.tenant_id=q.tenant_id AND l.quote_id=q.id) AS "replacementLines"
  FROM commerce.order_exchange_quotes q JOIN commerce.customers c ON c.id=q.customer_id AND c.tenant_id=q.tenant_id
  LEFT JOIN commerce.order_exchange_settlements st ON st.tenant_id=q.tenant_id AND st.quote_id=q.id
  WHERE q.tenant_id=:tenantId AND q.order_id=:orderId AND c.user_id=:userId AND (:storeId IS NULL OR q.store_id=:storeId)
  ORDER BY q.created_at DESC LIMIT 20`,{replacements:{tenantId,userId,orderId,storeId:storeId??null},type:QueryTypes.SELECT,transaction:tx}));
}

export async function getCustomerOrderExchangeSettlementStatus(tenantId:string,userId:string,orderId:string,quoteId:string,storeId?:string){
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT q.id AS "quoteId",q.status AS "quoteStatus",s.id AS "settlementId",
   s.settlement_type AS "settlementType",s.amount_minor::text AS "amountMinor",s.currency_code AS "currencyCode",
   s.status AS "settlementStatus",s.settled_at AS "settledAt",
   p.id AS "paymentAttemptId",p.status AS "paymentAttemptStatus",p.checkout_url AS "checkoutUrl",p.expires_at AS "paymentExpiresAt",
   p.provider_reference AS "paymentProviderReference",p.provider_session_id AS "paymentLinkId",p.last_error AS "paymentLastError",
   CASE WHEN p.status='confirmed' THEN p.updated_at ELSE NULL END AS "paymentConfirmedAt",
   COALESCE(pe.items,'[]'::jsonb) AS "paymentEvents",COALESCE(pe.event_count,0)::int AS "paymentEventCount",
   r.id AS "refundId",r.status AS "refundStatus",r.amount_minor::text AS "refundAmountMinor",r.confirmed_at AS "refundConfirmedAt",
   r.provider_refund_reference AS "providerRefundReference",r.dispatch_attempts AS "refundDispatchAttempts",r.last_error AS "refundLastError",
   r.updated_at AS "refundLastUpdatedAt",COALESCE(re.items,'[]'::jsonb) AS "refundEvents",COALESCE(re.event_count,0)::int AS "refundEventCount"
   FROM commerce.order_exchange_quotes q
   JOIN commerce.orders o ON o.id=q.order_id AND o.tenant_id=q.tenant_id
   JOIN commerce.customers c ON c.id=o.customer_id AND c.tenant_id=o.tenant_id
   JOIN commerce.order_exchange_settlements s ON s.quote_id=q.id AND s.tenant_id=q.tenant_id
   LEFT JOIN LATERAL(SELECT a.id,a.status,a.checkout_url,a.expires_at,a.provider_reference,a.provider_session_id,a.last_error,a.updated_at FROM commerce.order_exchange_settlement_payment_attempts a
    WHERE a.tenant_id=s.tenant_id AND a.settlement_id=s.id ORDER BY a.attempt_number DESC,a.id DESC LIMIT 1) p ON true
   LEFT JOIN commerce.order_exchange_settlement_refunds r ON r.tenant_id=s.tenant_id AND r.settlement_id=s.id
   LEFT JOIN LATERAL(SELECT jsonb_agg(jsonb_build_object('eventType',e.event_type,'providerReference',e.provider_reference,'occurredAt',e.occurred_at) ORDER BY e.occurred_at DESC,e.id DESC) AS items,
    (SELECT count(*)::int FROM commerce.order_exchange_settlement_payment_events ec WHERE ec.tenant_id=s.tenant_id AND ec.settlement_id=s.id) AS event_count
    FROM (SELECT e.event_type,e.provider_reference,e.occurred_at,e.id FROM commerce.order_exchange_settlement_payment_events e
     WHERE e.tenant_id=s.tenant_id AND e.settlement_id=s.id ORDER BY e.occurred_at DESC,e.id DESC LIMIT 20) e) pe ON true
   LEFT JOIN LATERAL(SELECT jsonb_agg(jsonb_build_object('eventType',e.event_type,'providerReference',e.provider_reference,'occurredAt',e.occurred_at) ORDER BY e.occurred_at DESC,e.id DESC) AS items,
    (SELECT count(*)::int FROM commerce.order_exchange_settlement_refund_events ec WHERE ec.tenant_id=r.tenant_id AND ec.refund_id=r.id) AS event_count
    FROM (SELECT e.event_type,e.provider_reference,e.occurred_at,e.id FROM commerce.order_exchange_settlement_refund_events e
     WHERE e.tenant_id=r.tenant_id AND e.refund_id=r.id ORDER BY e.occurred_at DESC,e.id DESC LIMIT 20) e) re ON true
   WHERE q.tenant_id=:tenantId AND q.order_id=:orderId AND q.id=:quoteId AND c.user_id=:userId
    AND (:storeId IS NULL OR q.store_id=:storeId)`,
   {replacements:{tenantId,userId,orderId,quoteId,storeId:storeId??null},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)fail("ORDER_EXCHANGE_SETTLEMENT_NOT_FOUND",404);
  return rows[0];
 });
}

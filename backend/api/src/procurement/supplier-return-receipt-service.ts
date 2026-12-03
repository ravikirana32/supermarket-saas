import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409):never=>{throw Object.assign(new Error(code),{statusCode});};
const quantityMilli=(value:string)=>{if(!/^\d{1,12}(\.\d{1,3})?$/.test(value))fail("SUPPLIER_RETURN_RECEIPT_QUANTITY_INVALID",400);const [whole,frac=""]=value.split(".");return BigInt(whole)*1000n+BigInt((frac+"000").slice(0,3));};
export async function recordSupplierReturnReceipt(tenantId:string,input:{
 returnId:string;supplierReference:string;receivedAt:string;notes?:string|null;idempotencyKey:string;actorUserId:string;
 lines:{returnLineId:string;acceptedQuantity:string;rejectedQuantity:string;discrepancyReason?:string|null}[];
}){
 if(!/^[A-Za-z0-9._:-]{12,120}$/.test(input.idempotencyKey))fail("SUPPLIER_RETURN_RECEIPT_IDEMPOTENCY_KEY_INVALID",400);
 if(!input.lines.length||input.lines.length>200||new Set(input.lines.map(x=>x.returnLineId)).size!==input.lines.length)fail("SUPPLIER_RETURN_RECEIPT_LINES_INVALID",400);
 if(!input.supplierReference.trim()||input.supplierReference.trim().length>120)fail("SUPPLIER_RETURN_SUPPLIER_REFERENCE_REQUIRED",400);
 const receivedAt=new Date(input.receivedAt);if(!Number.isFinite(receivedAt.getTime())||receivedAt.getTime()>Date.now()+300000)fail("SUPPLIER_RETURN_RECEIVED_AT_INVALID",400);
 const normalized=[...input.lines].map(x=>({returnLineId:x.returnLineId,acceptedQuantity:x.acceptedQuantity,rejectedQuantity:x.rejectedQuantity,
  discrepancyReason:x.discrepancyReason?.trim()||null})).sort((a,b)=>a.returnLineId.localeCompare(b.returnLineId));
 const fingerprint=createHash("sha256").update(JSON.stringify({returnId:input.returnId,supplierReference:input.supplierReference.trim(),
  receivedAt:receivedAt.toISOString(),notes:input.notes?.trim()??null,lines:normalized})).digest("hex");
 return withTenantTransaction(tenantId,async tx=>{
  await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended(:key,0))",{replacements:{key:"supplier-return-receipt:"+tenantId+":"+input.returnId},transaction:tx});
  const prior=await sequelize.query<any>("SELECT id,request_fingerprint AS fingerprint,outcome FROM procurement.supplier_return_receipts WHERE tenant_id=:tenantId AND idempotency_key=:key FOR UPDATE",
   {replacements:{tenantId,key:input.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].fingerprint!==fingerprint)fail("SUPPLIER_RETURN_RECEIPT_IDEMPOTENCY_CONFLICT",409);return {id:prior[0].id,outcome:prior[0].outcome,replayed:true};}
  const returns=await sequelize.query<any>("SELECT id,status FROM procurement.supplier_returns WHERE tenant_id=:tenantId AND id=:returnId FOR UPDATE",
   {replacements:{tenantId,returnId:input.returnId},type:QueryTypes.SELECT,transaction:tx});
  if(!returns.length)fail("SUPPLIER_RETURN_NOT_FOUND",404);
  if(returns[0].status!=="dispatched")fail("SUPPLIER_RETURN_NOT_DISPATCHED",409);
  const stored=await sequelize.query<any>("SELECT id,quantity::text FROM procurement.supplier_return_lines WHERE tenant_id=:tenantId AND return_id=:returnId ORDER BY id FOR UPDATE",
   {replacements:{tenantId,returnId:input.returnId},type:QueryTypes.SELECT,transaction:tx});
  if(stored.length!==normalized.length)fail("SUPPLIER_RETURN_RECEIPT_MUST_COVER_ALL_LINES",409);
  const storedMap=new Map(stored.map((x:any)=>[x.id,x]));
  let acceptedTotal=0n,rejectedTotal=0n,dispatchedTotal=0n;
  for(const line of normalized){
   const original=storedMap.get(line.returnLineId);if(!original)fail("SUPPLIER_RETURN_RECEIPT_LINE_NOT_IN_RETURN",409);
   const accepted=quantityMilli(line.acceptedQuantity),rejected=quantityMilli(line.rejectedQuantity),dispatched=quantityMilli(original.quantity);
   if(accepted<0n||rejected<0n||accepted+rejected!==dispatched)fail("SUPPLIER_RETURN_RECEIPT_QUANTITY_MISMATCH",409);
   if(rejected>0n&&!line.discrepancyReason)fail("SUPPLIER_RETURN_DISCREPANCY_REASON_REQUIRED",400);
   acceptedTotal+=accepted;rejectedTotal+=rejected;dispatchedTotal+=dispatched;
  }
  const outcome=acceptedTotal===dispatchedTotal?"accepted":acceptedTotal===0n?"rejected":"partially_accepted";
  const head=await sequelize.query<any>(`INSERT INTO procurement.supplier_return_receipts
   (tenant_id,return_id,supplier_reference,supplier_received_at,outcome,notes,recorded_by,idempotency_key,request_fingerprint)
   VALUES(:tenantId,:returnId,:reference,:receivedAt,:outcome,:notes,:actor,:key,:fingerprint)
   RETURNING id,outcome,supplier_received_at AS "supplierReceivedAt",created_at AS "createdAt"`,
   {replacements:{tenantId,returnId:input.returnId,reference:input.supplierReference.trim(),receivedAt,outcome,
    notes:input.notes?.trim()||null,actor:input.actorUserId,key:input.idempotencyKey,fingerprint},type:QueryTypes.SELECT,transaction:tx});
  for(const line of normalized){
   const original=storedMap.get(line.returnLineId);
   await sequelize.query(`INSERT INTO procurement.supplier_return_receipt_lines
    (tenant_id,receipt_id,return_id,return_line_id,dispatched_quantity,accepted_quantity,rejected_quantity,discrepancy_reason)
    VALUES(:tenantId,:receiptId,:returnId,:lineId,:dispatched,:accepted,:rejected,:reason)`,
    {replacements:{tenantId,receiptId:head[0].id,returnId:input.returnId,lineId:line.returnLineId,dispatched:original.quantity,
     accepted:line.acceptedQuantity,rejected:line.rejectedQuantity,reason:line.discrepancyReason},transaction:tx});
   await sequelize.query("UPDATE procurement.supplier_return_lines SET accepted_quantity=:accepted,rejected_quantity=:rejected WHERE tenant_id=:tenantId AND id=:lineId",
    {replacements:{tenantId,lineId:line.returnLineId,accepted:line.acceptedQuantity,rejected:line.rejectedQuantity},transaction:tx});
  }
  await sequelize.query("UPDATE procurement.supplier_returns SET status='received_by_supplier',updated_at=now() WHERE tenant_id=:tenantId AND id=:returnId",
   {replacements:{tenantId,returnId:input.returnId},transaction:tx});
  return {...head[0],replayed:false,acceptedQuantityMilli:acceptedTotal.toString(),rejectedQuantityMilli:rejectedTotal.toString(),dispatchedQuantityMilli:dispatchedTotal.toString()};
 });
}
export async function getSupplierReturnReceipt(tenantId:string,returnId:string){
 return withTenantTransaction(tenantId,async tx=>{
  const headers=await sequelize.query<any>(`SELECT r.id,r.return_id AS "returnId",r.supplier_reference AS "supplierReference",
   r.supplier_received_at AS "supplierReceivedAt",r.outcome,r.notes,r.recorded_by AS "recordedBy",r.created_at AS "createdAt"
   FROM procurement.supplier_return_receipts r WHERE r.tenant_id=:tenantId AND r.return_id=:returnId`,
   {replacements:{tenantId,returnId},type:QueryTypes.SELECT,transaction:tx});
  if(!headers.length)return null;
  const lines=await sequelize.query<any>(`SELECT l.return_line_id AS "returnLineId",l.dispatched_quantity::text AS "dispatchedQuantity",
   l.accepted_quantity::text AS "acceptedQuantity",l.rejected_quantity::text AS "rejectedQuantity",
   l.discrepancy_reason AS "discrepancyReason"
   FROM procurement.supplier_return_receipt_lines l WHERE l.tenant_id=:tenantId AND l.receipt_id=:receiptId ORDER BY l.return_line_id`,
   {replacements:{tenantId,receiptId:headers[0].id},type:QueryTypes.SELECT,transaction:tx});
  return {...headers[0],lines};
 });
}

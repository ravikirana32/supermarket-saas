import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {paySupplierInvoice} from "./service.js";
const fail=(message:string,statusCode=409)=>Object.assign(new Error(message),{statusCode});
type Payload={invoiceId:string;paymentDate:string;amountMinor:string;paymentAccountCode:string;reference?:string|null;idempotencyKey:string;tdsBaseMinor:string;tdsSection?:string;tdsRateBasisPoints:number;tdsAccountCode?:string;tdsCertificateNumber?:string};
const hash=(p:Payload)=>createHash("sha256").update(JSON.stringify(p)).digest("hex");
export async function createSupplierPaymentApprovalRequest(tenantId:string,userId:string,payload:Payload){
 const fingerprint=hash(payload);
 return withTenantTransaction(tenantId,async tx=>{
  const old=await sequelize.query<any>(`SELECT id,status,request_fingerprint AS "fingerprint" FROM finance.supplier_payment_approval_requests WHERE tenant_id=:tenantId AND idempotency_key=:key`,{replacements:{tenantId,key:payload.idempotencyKey},type:QueryTypes.SELECT,transaction:tx});
  if(old.length){if(old[0].fingerprint!==fingerprint)throw fail("SUPPLIER_PAYMENT_APPROVAL_IDEMPOTENCY_CONFLICT");return {requestId:old[0].id,status:old[0].status,replayed:true};}
  const inv=await sequelize.query<any>(`SELECT id,status,approval_status AS "approvalStatus" FROM finance.supplier_invoices WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,{replacements:{tenantId,id:payload.invoiceId},type:QueryTypes.SELECT,transaction:tx});
  if(!inv.length||!["posted","partially_paid"].includes(inv[0].status))throw fail("POSTED_SUPPLIER_INVOICE_NOT_FOUND",404);
  if(inv[0].approvalStatus!=="approved")throw fail("SUPPLIER_INVOICE_APPROVAL_REQUIRED");
  const rows=await sequelize.query<any>(`INSERT INTO finance.supplier_payment_approval_requests(tenant_id,invoice_id,requested_by,idempotency_key,request_fingerprint,payload) VALUES(:tenantId,:invoiceId,:userId,:key,:fingerprint,CAST(:payload AS jsonb)) RETURNING id,status`,{replacements:{tenantId,invoiceId:payload.invoiceId,userId,key:payload.idempotencyKey,fingerprint,payload:JSON.stringify(payload)},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_payment_approval_events(tenant_id,request_id,actor_user_id,decision,note) VALUES(:tenantId,:id,:userId,'requested','Supplier payment approval requested')`,{replacements:{tenantId,id:rows[0].id,userId},transaction:tx});
  return {requestId:rows[0].id,status:rows[0].status,replayed:false};
 });
}
export async function reviewSupplierPaymentApprovalRequest(tenantId:string,userId:string,id:string,input:{decision:"approved"|"rejected";note:string}){
 const note=input.note.trim();if(note.length<5||note.length>500)throw fail("SUPPLIER_PAYMENT_APPROVAL_NOTE_REQUIRED",400);
 const result=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,requested_by AS "requestedBy",reviewed_by AS "reviewedBy",status,payload FROM finance.supplier_payment_approval_requests WHERE tenant_id=:tenantId AND id=:id FOR UPDATE`,{replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SUPPLIER_PAYMENT_APPROVAL_REQUEST_NOT_FOUND",404);const r=rows[0];
  if(r.requestedBy===userId)throw fail("SUPPLIER_PAYMENT_MAKER_CANNOT_APPROVE_OWN_REQUEST",403);
  if(r.status==="pending"){
   await sequelize.query(`UPDATE finance.supplier_payment_approval_requests SET status=:decision,reviewed_by=:userId,reviewed_at=now(),review_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND id=:id`,{replacements:{tenantId,id,userId,decision:input.decision,note},transaction:tx});
   await sequelize.query(`INSERT INTO finance.supplier_payment_approval_events(tenant_id,request_id,actor_user_id,decision,note) VALUES(:tenantId,:id,:userId,:decision,:note)`,{replacements:{tenantId,id,userId,decision:input.decision,note},transaction:tx});
   return {status:input.decision,payload:r.payload,replayed:false};
  }
  if(r.status===input.decision&&r.reviewedBy===userId)return {status:r.status,payload:r.payload,replayed:true};
  throw fail("SUPPLIER_PAYMENT_APPROVAL_ALREADY_REVIEWED");
 });
 if(result.status==="rejected")return {requestId:id,status:"rejected",replayed:result.replayed};
 const payload=(typeof result.payload==="string"?JSON.parse(result.payload):result.payload) as Payload;
 const payment=await paySupplierInvoice(tenantId,userId,payload);
 return {requestId:id,status:"approved",payment,replayed:result.replayed};
}
export async function listSupplierPaymentApprovalRequests(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT r.id AS "requestId",r.invoice_id AS "invoiceId",i.invoice_number AS "invoiceNumber",s.name AS "supplierName",r.status,r.requested_by AS "requestedBy",r.reviewed_by AS "reviewedBy",r.reviewed_at AS "reviewedAt",r.review_note AS "reviewNote",r.created_at AS "createdAt",r.payload->>'amountMinor' AS "amountMinor",r.payload->>'paymentDate' AS "paymentDate" FROM finance.supplier_payment_approval_requests r JOIN finance.supplier_invoices i ON i.id=r.invoice_id AND i.tenant_id=r.tenant_id JOIN procurement.suppliers s ON s.id=i.supplier_id AND s.tenant_id=i.tenant_id WHERE r.tenant_id=:tenantId ORDER BY r.created_at DESC LIMIT 200`,{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}

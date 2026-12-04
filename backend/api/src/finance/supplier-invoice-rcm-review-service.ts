import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
export async function listSupplierInvoiceRcmReviewQueue(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT l.id AS "invoiceLineId",i.id AS "invoiceId",i.invoice_number AS "invoiceNumber",
  i.invoice_date AS "invoiceDate",s.name AS "supplierName",l.line_number AS "lineNumber",l.description,
  l.hsn_sac_code AS "hsnSacCode",l.taxable_minor::text AS "taxableMinor",l.tax_minor::text AS "taxMinor",
  l.cgst_minor::text AS "cgstMinor",l.sgst_minor::text AS "sgstMinor",l.igst_minor::text AS "igstMinor",
  l.cess_minor::text AS "cessMinor",r.decision,r.reviewed_by AS "reviewedBy",r.reviewed_at AS "reviewedAt",r.note AS "reviewNote"
  FROM finance.supplier_invoice_lines l
  JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
  JOIN procurement.suppliers s ON s.id=i.supplier_id AND s.tenant_id=i.tenant_id
  LEFT JOIN finance.supplier_invoice_rcm_reviews r ON r.tenant_id=l.tenant_id AND r.invoice_line_id=l.id
  WHERE l.tenant_id=:tenantId AND l.reverse_charge=true
  ORDER BY i.invoice_date DESC,i.invoice_number,l.line_number LIMIT 500`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}
export async function reviewSupplierInvoiceRcmLine(tenantId:string,userId:string,lineId:string,input:{decision:"applicable"|"not_applicable";note:string}){
 const note=input.note.trim();if(note.length<5)throw fail("SUPPLIER_INVOICE_RCM_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT l.id,l.reverse_charge,i.created_by AS "invoiceCreatedBy"
   FROM finance.supplier_invoice_lines l JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
   WHERE l.tenant_id=:tenantId AND l.id=:lineId FOR UPDATE OF l,i`,
   {replacements:{tenantId,lineId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SUPPLIER_INVOICE_LINE_NOT_FOUND",404);
  if(!rows[0].reverse_charge)throw fail("SUPPLIER_INVOICE_LINE_NOT_MARKED_REVERSE_CHARGE",409);
  if(rows[0].invoiceCreatedBy===userId)throw fail("SUPPLIER_INVOICE_RCM_MAKER_CANNOT_REVIEW",403);
  const existing=await sequelize.query<any>("SELECT id FROM finance.supplier_invoice_rcm_reviews WHERE tenant_id=:tenantId AND invoice_line_id=:lineId",{replacements:{tenantId,lineId},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length)throw fail("SUPPLIER_INVOICE_RCM_ALREADY_REVIEWED",409);
  const review=await sequelize.query<any>(`INSERT INTO finance.supplier_invoice_rcm_reviews(tenant_id,invoice_line_id,decision,reviewed_by,note)
   VALUES(:tenantId,:lineId,:decision,:userId,:note) RETURNING id,decision,reviewed_at AS "reviewedAt"`,
   {replacements:{tenantId,lineId,decision:input.decision,userId,note},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_invoice_rcm_review_events(tenant_id,review_id,invoice_line_id,actor_user_id,event_type,metadata)
   VALUES(:tenantId,:reviewId,:lineId,:userId,:event,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,reviewId:review[0].id,lineId,userId,event:"reviewed_"+input.decision,metadata:JSON.stringify({decision:input.decision,note})},transaction:tx});
  return {invoiceLineId:lineId,...review[0]};
 });
}

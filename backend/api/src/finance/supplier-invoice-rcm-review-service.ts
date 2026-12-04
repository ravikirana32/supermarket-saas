import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
export async function listSupplierInvoiceRcmReviewQueue(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT l.id AS "invoiceLineId",i.id AS "invoiceId",i.invoice_number AS "invoiceNumber",
  i.invoice_date AS "invoiceDate",s.name AS "supplierName",l.line_number AS "lineNumber",l.description,
  l.hsn_sac_code AS "hsnSacCode",l.taxable_minor::text AS "taxableMinor",l.tax_minor::text AS "taxMinor",
  l.cgst_minor::text AS "cgstMinor",l.sgst_minor::text AS "sgstMinor",l.igst_minor::text AS "igstMinor",
  l.cess_minor::text AS "cessMinor",a.id AS "assessmentId",a.taxable_base_minor::text AS "assessedTaxableBaseMinor",a.cgst_minor::text AS "assessedCgstMinor",a.sgst_minor::text AS "assessedSgstMinor",a.igst_minor::text AS "assessedIgstMinor",a.cess_minor::text AS "assessedCessMinor",a.total_tax_minor::text AS "assessedTotalTaxMinor",a.itc_treatment AS "itcTreatment",a.calculation_reference AS "calculationReference",jp.journal_entry_id AS "journalEntryId",je.journal_number AS "journalNumber",je.status AS "journalStatus",r.decision,r.reviewed_by AS "reviewedBy",r.reviewed_at AS "reviewedAt",r.note AS "reviewNote"
  FROM finance.supplier_invoice_lines l
  JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
  JOIN procurement.suppliers s ON s.id=i.supplier_id AND s.tenant_id=i.tenant_id
  LEFT JOIN finance.supplier_invoice_rcm_reviews r ON r.tenant_id=l.tenant_id AND r.invoice_line_id=l.id
  LEFT JOIN finance.supplier_invoice_rcm_assessments a ON a.tenant_id=l.tenant_id AND a.invoice_line_id=l.id
  LEFT JOIN finance.supplier_invoice_rcm_journal_postings jp ON jp.tenant_id=l.tenant_id AND jp.assessment_id=a.id
  LEFT JOIN finance.journal_entries je ON je.tenant_id=jp.tenant_id AND je.id=jp.journal_entry_id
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

export async function createSupplierInvoiceRcmAssessment(tenantId:string,userId:string,lineId:string,input:{
 taxableBaseMinor:string;cgstMinor:string;sgstMinor:string;igstMinor:string;cessMinor:string;
 itcTreatment:"eligible"|"ineligible";calculationReference:string;note:string;
}){
 const values=[input.taxableBaseMinor,input.cgstMinor,input.sgstMinor,input.igstMinor,input.cessMinor];
 if(values.some(v=>!/^\\d{1,14}$/.test(v)))throw fail("SUPPLIER_INVOICE_RCM_ASSESSMENT_AMOUNT_INVALID",400);
 const base=BigInt(input.taxableBaseMinor),cgst=BigInt(input.cgstMinor),sgst=BigInt(input.sgstMinor),igst=BigInt(input.igstMinor),cess=BigInt(input.cessMinor),total=cgst+sgst+igst+cess;
 if(base<=0n||total<=0n)throw fail("SUPPLIER_INVOICE_RCM_ASSESSMENT_AMOUNT_REQUIRED",400);
 if(input.calculationReference.trim().length<4||input.calculationReference.trim().length>240)throw fail("SUPPLIER_INVOICE_RCM_CALCULATION_REFERENCE_REQUIRED",400);
 if(input.note.trim().length<5)throw fail("SUPPLIER_INVOICE_RCM_ASSESSMENT_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const lines=await sequelize.query<any>(`SELECT l.id,l.reverse_charge,l.taxable_minor::text AS "taxableMinor",i.created_by AS "invoiceCreatedBy",
   r.decision AS "reviewDecision"
   FROM finance.supplier_invoice_lines l
   JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
   LEFT JOIN finance.supplier_invoice_rcm_reviews r ON r.tenant_id=l.tenant_id AND r.invoice_line_id=l.id
   WHERE l.tenant_id=:tenantId AND l.id=:lineId FOR UPDATE OF l,i`,
   {replacements:{tenantId,lineId},type:QueryTypes.SELECT,transaction:tx});
  if(!lines.length)throw fail("SUPPLIER_INVOICE_LINE_NOT_FOUND",404);
  const line=lines[0];
  if(!line.reverse_charge||line.reviewDecision!=="applicable")throw fail("SUPPLIER_INVOICE_RCM_APPLICABILITY_REVIEW_REQUIRED",409);
  if(line.invoiceCreatedBy===userId)throw fail("SUPPLIER_INVOICE_RCM_MAKER_CANNOT_ASSESS",403);
  if(BigInt(line.taxableMinor)!==base)throw fail("SUPPLIER_INVOICE_RCM_ASSESSMENT_BASE_MISMATCH",409);
  const existing=await sequelize.query<any>("SELECT id FROM finance.supplier_invoice_rcm_assessments WHERE tenant_id=:tenantId AND invoice_line_id=:lineId",{replacements:{tenantId,lineId},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length)throw fail("SUPPLIER_INVOICE_RCM_ASSESSMENT_ALREADY_EXISTS",409);
  const rows=await sequelize.query<any>(`INSERT INTO finance.supplier_invoice_rcm_assessments(tenant_id,invoice_line_id,taxable_base_minor,cgst_minor,sgst_minor,igst_minor,cess_minor,total_tax_minor,itc_treatment,calculation_reference,note,assessed_by)
   VALUES(:tenantId,:lineId,:base,:cgst,:sgst,:igst,:cess,:total,:itc,:reference,:note,:userId)
   RETURNING id,total_tax_minor::text AS "totalTaxMinor",itc_treatment AS "itcTreatment",assessed_at AS "assessedAt"`,
   {replacements:{tenantId,lineId,base:base.toString(),cgst:cgst.toString(),sgst:sgst.toString(),igst:igst.toString(),cess:cess.toString(),total:total.toString(),itc:input.itcTreatment,reference:input.calculationReference.trim(),note:input.note.trim(),userId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_invoice_rcm_assessment_events(tenant_id,assessment_id,invoice_line_id,actor_user_id,event_type,metadata)
   VALUES(:tenantId,:assessmentId,:lineId,:userId,'assessment_recorded',CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,assessmentId:rows[0].id,lineId,userId,metadata:JSON.stringify({taxableBaseMinor:base.toString(),cgstMinor:cgst.toString(),sgstMinor:sgst.toString(),igstMinor:igst.toString(),cessMinor:cess.toString(),totalTaxMinor:total.toString(),itcTreatment:input.itcTreatment,calculationReference:input.calculationReference.trim(),note:input.note.trim()})},transaction:tx});
  return {invoiceLineId:lineId,...rows[0]};
 });
}

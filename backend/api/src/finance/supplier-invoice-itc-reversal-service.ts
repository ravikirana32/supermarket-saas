import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
type Components={cgstMinor:string;sgstMinor:string;igstMinor:string;cessMinor:string};
const amountFields=["cgstMinor","sgstMinor","igstMinor","cessMinor"] as const;
export async function createSupplierInvoiceItcReversalRequest(tenantId:string,userId:string,lineId:string,input:{
 reasonCode:"blocked_credit"|"supplier_unpaid_180_days"|"goods_returned"|"supplier_credit_note"|"other";
 cgstMinor:string;sgstMinor:string;igstMinor:string;cessMinor:string;evidenceReference:string;note:string;
}){
 const amounts:Components={cgstMinor:input.cgstMinor,sgstMinor:input.sgstMinor,igstMinor:input.igstMinor,cessMinor:input.cessMinor};
 if(amountFields.some(k=>!/^\\d{1,14}$/.test(amounts[k])))throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_AMOUNT_INVALID",400);
 const total=amountFields.reduce((sum,k)=>sum+BigInt(amounts[k]),0n);
 if(total<=0n)throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_AMOUNT_REQUIRED",400);
 const evidence=input.evidenceReference.trim(),note=input.note.trim();
 if(evidence.length<4||evidence.length>240)throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_EVIDENCE_REQUIRED",400);
 if(note.length<5)throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT l.id,l.cgst_minor::text AS "lineCgstMinor",l.sgst_minor::text AS "lineSgstMinor",
   l.igst_minor::text AS "lineIgstMinor",l.cess_minor::text AS "lineCessMinor",
   i.created_by AS "invoiceCreatedBy",r.decision AS "itcDecision",r.reviewed_by AS "itcReviewer"
   FROM finance.supplier_invoice_lines l
   JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
   JOIN finance.supplier_invoice_itc_reviews r ON r.tenant_id=l.tenant_id AND r.invoice_line_id=l.id
   WHERE l.tenant_id=:tenantId AND l.id=:lineId FOR UPDATE OF l,i,r`,
   {replacements:{tenantId,lineId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SUPPLIER_INVOICE_ITC_ELIGIBILITY_REVIEW_REQUIRED",409);
  const line=rows[0];if(line.itcDecision!=="eligible")throw fail("SUPPLIER_INVOICE_ITC_NOT_ELIGIBLE",409);
  if(line.invoiceCreatedBy===userId||line.itcReviewer===userId)throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_MAKER_CANNOT_REQUEST",403);
  const prior=await sequelize.query<any>(`SELECT COALESCE(SUM(cgst_minor),0)::text AS cgst,COALESCE(SUM(sgst_minor),0)::text AS sgst,
   COALESCE(SUM(igst_minor),0)::text AS igst,COALESCE(SUM(cess_minor),0)::text AS cess
   FROM finance.supplier_invoice_itc_reversal_requests WHERE tenant_id=:tenantId AND invoice_line_id=:lineId AND status IN ('pending','approved')`,
   {replacements:{tenantId,lineId},type:QueryTypes.SELECT,transaction:tx});
  const priorValues=[BigInt(prior[0].cgst),BigInt(prior[0].sgst),BigInt(prior[0].igst),BigInt(prior[0].cess)];
  const lineValues=[BigInt(line.lineCgstMinor),BigInt(line.lineSgstMinor),BigInt(line.lineIgstMinor),BigInt(line.lineCessMinor)];
  const requestValues=[BigInt(input.cgstMinor),BigInt(input.sgstMinor),BigInt(input.igstMinor),BigInt(input.cessMinor)];
  for(let i=0;i<4;i++)if(priorValues[i]+requestValues[i]>lineValues[i])throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_EXCEEDS_ELIGIBLE_COMPONENT",409);
  const rowsCreated=await sequelize.query<any>(`INSERT INTO finance.supplier_invoice_itc_reversal_requests(tenant_id,invoice_line_id,reason_code,cgst_minor,sgst_minor,igst_minor,cess_minor,total_minor,evidence_reference,note,requested_by)
   VALUES(:tenantId,:lineId,:reason,:cgst,:sgst,:igst,:cess,:total,:evidence,:note,:userId)
   RETURNING id,status,total_minor::text AS "totalMinor",created_at AS "createdAt"`,
   {replacements:{tenantId,lineId,reason:input.reasonCode,cgst:input.cgstMinor,sgst:input.sgstMinor,igst:input.igstMinor,cess:input.cessMinor,total:total.toString(),evidence,note,userId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_invoice_itc_reversal_events(tenant_id,request_id,invoice_line_id,actor_user_id,event_type,metadata)
   VALUES(:tenantId,:requestId,:lineId,:userId,'requested',CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,requestId:rowsCreated[0].id,lineId,userId,metadata:JSON.stringify({reasonCode:input.reasonCode,...amounts,totalMinor:total.toString(),evidenceReference:evidence,note})},transaction:tx});
  return {invoiceLineId:lineId,...rowsCreated[0]};
 });
}
export async function reviewSupplierInvoiceItcReversalRequest(tenantId:string,userId:string,requestId:string,input:{decision:"approved"|"rejected";note:string}){
 const note=input.note.trim();if(note.length<5)throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT q.id,q.invoice_line_id AS "invoiceLineId",q.requested_by AS "requestedBy",q.status,
   i.created_by AS "invoiceCreatedBy",r.reviewed_by AS "itcReviewer",
   l.cgst_minor::text AS "lineCgst",l.sgst_minor::text AS "lineSgst",l.igst_minor::text AS "lineIgst",l.cess_minor::text AS "lineCess"
   FROM finance.supplier_invoice_itc_reversal_requests q
   JOIN finance.supplier_invoice_lines l ON l.id=q.invoice_line_id AND l.tenant_id=q.tenant_id
   JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
   JOIN finance.supplier_invoice_itc_reviews r ON r.tenant_id=l.tenant_id AND r.invoice_line_id=l.id
   WHERE q.tenant_id=:tenantId AND q.id=:requestId FOR UPDATE OF q,l,i,r`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_REQUEST_NOT_FOUND",404);
  const row=rows[0];if(row.requestedBy===userId||row.invoiceCreatedBy===userId||row.itcReviewer===userId)throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_REVIEWER_NOT_INDEPENDENT",403);
  if(row.status!=="pending")throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_NOT_PENDING",409);
  if(input.decision==="approved"){
   const totals=await sequelize.query<any>(`SELECT COALESCE(SUM(cgst_minor),0)::text AS cgst,COALESCE(SUM(sgst_minor),0)::text AS sgst,
    COALESCE(SUM(igst_minor),0)::text AS igst,COALESCE(SUM(cess_minor),0)::text AS cess
    FROM finance.supplier_invoice_itc_reversal_requests WHERE tenant_id=:tenantId AND invoice_line_id=:lineId AND status IN ('pending','approved')`,
    {replacements:{tenantId,lineId:row.invoiceLineId},type:QueryTypes.SELECT,transaction:tx});
   const lineAmounts=[BigInt(row.lineCgst),BigInt(row.lineSgst),BigInt(row.lineIgst),BigInt(row.lineCess)];
   const reversalAmounts=[BigInt(totals[0].cgst),BigInt(totals[0].sgst),BigInt(totals[0].igst),BigInt(totals[0].cess)];
   for(let i=0;i<4;i++)if(reversalAmounts[i]>lineAmounts[i])throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_EXCEEDS_ELIGIBLE_COMPONENT",409);
  }
  await sequelize.query(`UPDATE finance.supplier_invoice_itc_reversal_requests SET status=:status,reviewed_by=:userId,reviewed_at=now(),review_note=:note
   WHERE tenant_id=:tenantId AND id=:requestId`,
   {replacements:{tenantId,requestId,status:input.decision,userId,note},transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_invoice_itc_reversal_events(tenant_id,request_id,invoice_line_id,actor_user_id,event_type,metadata)
   VALUES(:tenantId,:requestId,:lineId,:userId,:event,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,requestId,lineId:row.invoiceLineId,userId,event:input.decision,metadata:JSON.stringify({decision:input.decision,note})},transaction:tx});
  return {requestId,status:input.decision};
 });
}
export async function listSupplierInvoiceItcReversalRequests(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT q.id,q.invoice_line_id AS "invoiceLineId",i.invoice_number AS "invoiceNumber",
  s.name AS "supplierName",l.line_number AS "lineNumber",q.reason_code AS "reasonCode",q.cgst_minor::text AS "cgstMinor",
  q.sgst_minor::text AS "sgstMinor",q.igst_minor::text AS "igstMinor",q.cess_minor::text AS "cessMinor",
  q.total_minor::text AS "totalMinor",q.evidence_reference AS "evidenceReference",q.note,q.status,
  q.requested_by AS "requestedBy",q.reviewed_by AS "reviewedBy",q.reviewed_at AS "reviewedAt",q.review_note AS "reviewNote",q.created_at AS "createdAt"
  FROM finance.supplier_invoice_itc_reversal_requests q
  JOIN finance.supplier_invoice_lines l ON l.id=q.invoice_line_id AND l.tenant_id=q.tenant_id
  JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
  JOIN procurement.suppliers s ON s.id=i.supplier_id AND s.tenant_id=i.tenant_id
  WHERE q.tenant_id=:tenantId ORDER BY q.created_at DESC LIMIT 200`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}

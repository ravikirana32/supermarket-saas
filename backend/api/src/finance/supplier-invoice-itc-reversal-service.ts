import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {createJournalInTransaction} from "./service.js";
const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
type Components={cgstMinor:string;sgstMinor:string;igstMinor:string;cessMinor:string};
const amountFields=["cgstMinor","sgstMinor","igstMinor","cessMinor"] as const;
export async function createSupplierInvoiceItcReversalRequest(tenantId:string,userId:string,lineId:string,input:{
 reasonCode:"blocked_credit"|"supplier_unpaid_180_days"|"goods_returned"|"supplier_credit_note"|"other";
 cgstMinor:string;sgstMinor:string;igstMinor:string;cessMinor:string;evidenceReference:string;note:string;
}){
 const amounts:Components={cgstMinor:input.cgstMinor,sgstMinor:input.sgstMinor,igstMinor:input.igstMinor,cessMinor:input.cessMinor};
 if(amountFields.some(k=>!/^\d{1,14}$/.test(amounts[k])))throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_AMOUNT_INVALID",400);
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
  s.name AS "supplierName",i.invoice_date AS "invoiceDate",l.line_number AS "lineNumber",q.reason_code AS "reasonCode",q.cgst_minor::text AS "cgstMinor",
  q.sgst_minor::text AS "sgstMinor",q.igst_minor::text AS "igstMinor",q.cess_minor::text AS "cessMinor",
  q.total_minor::text AS "totalMinor",q.evidence_reference AS "evidenceReference",q.note,q.status,
  q.requested_by AS "requestedBy",q.reviewed_by AS "reviewedBy",q.reviewed_at AS "reviewedAt",q.review_note AS "reviewNote",q.created_at AS "createdAt",p.id AS "postingId",p.journal_entry_id AS "journalEntryId",p.journal_number AS "journalNumber",p.posting_date AS "postingDate",p.functional_currency_code AS "functionalCurrencyCode",p.offset_account_code AS "offsetAccountCode",p.amount_functional_minor::text AS "amountFunctionalMinor"
  FROM finance.supplier_invoice_itc_reversal_requests q
  JOIN finance.supplier_invoice_lines l ON l.id=q.invoice_line_id AND l.tenant_id=q.tenant_id
  JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
  JOIN procurement.suppliers s ON s.id=i.supplier_id AND s.tenant_id=i.tenant_id
  LEFT JOIN finance.supplier_invoice_itc_reversal_postings p ON p.tenant_id=q.tenant_id AND p.request_id=q.id
  WHERE q.tenant_id=:tenantId ORDER BY q.created_at DESC LIMIT 200`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}

function convertItcReversalMinor(amount:string,rate:string){
 const [whole,fraction=""]=String(rate).split(".");
 if(!/^[0-9]+$/.test(whole)||!/^[0-9]*$/.test(fraction))throw fail("SUPPLIER_INVOICE_ITC_FX_RATE_INVALID",409);
 const denominator=10n**BigInt(fraction.length),numerator=BigInt(whole)*denominator+BigInt(fraction||"0");
 if(numerator<=0n)throw fail("SUPPLIER_INVOICE_ITC_FX_RATE_INVALID",409);
 return ((BigInt(amount)*numerator+denominator/2n)/denominator).toString();
}
export async function postSupplierInvoiceItcReversalJournal(tenantId:string,userId:string,requestId:string,input:{postingDate:string;offsetAccountCode:string;note:string}){
 const offsetCode=input.offsetAccountCode.trim(),note=input.note.trim();
 if(!/^[A-Za-z0-9._-]{2,24}$/.test(offsetCode))throw fail("SUPPLIER_INVOICE_ITC_OFFSET_ACCOUNT_INVALID",400);
 if(note.length<5||note.length>500)throw fail("SUPPLIER_INVOICE_ITC_POSTING_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT q.id,q.invoice_line_id AS "invoiceLineId",q.status AS "requestStatus",q.requested_by AS "requestedBy",
   q.reviewed_by AS "requestReviewer",q.reason_code AS "reasonCode",q.cgst_minor::text AS "cgstMinor",q.sgst_minor::text AS "sgstMinor",
   q.igst_minor::text AS "igstMinor",q.cess_minor::text AS "cessMinor",q.total_minor::text AS "totalMinor",
   l.tax_minor::text AS "lineTaxMinor",l.cgst_minor::text AS "lineCgstMinor",l.sgst_minor::text AS "lineSgstMinor",
   l.igst_minor::text AS "lineIgstMinor",l.cess_minor::text AS "lineCessMinor",l.reverse_charge AS "reverseCharge",
   i.id AS "invoiceId",i.invoice_number AS "invoiceNumber",i.invoice_date::text AS "invoiceDate",i.status AS "invoiceStatus",
   i.approval_status AS "approvalStatus",i.created_by AS "invoiceCreatedBy",i.functional_currency_code AS "functionalCurrency",
   i.exchange_rate::text AS "exchangeRate",r.decision AS "itcDecision",r.reviewed_by AS "itcReviewer",
   rr.reviewed_by AS "rcmReviewer",ra.assessed_by AS "rcmAssessor",ra.id AS "rcmAssessmentId",ra.itc_treatment AS "rcmItcTreatment"
   FROM finance.supplier_invoice_itc_reversal_requests q
   JOIN finance.supplier_invoice_lines l ON l.id=q.invoice_line_id AND l.tenant_id=q.tenant_id
   JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
   JOIN finance.supplier_invoice_itc_reviews r ON r.tenant_id=l.tenant_id AND r.invoice_line_id=l.id
   LEFT JOIN finance.supplier_invoice_rcm_reviews rr ON rr.tenant_id=l.tenant_id AND rr.invoice_line_id=l.id
   LEFT JOIN finance.supplier_invoice_rcm_assessments ra ON ra.tenant_id=l.tenant_id AND ra.invoice_line_id=l.id
   WHERE q.tenant_id=:tenantId AND q.id=:requestId FOR UPDATE OF q,l,i,r`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_REQUEST_NOT_FOUND",404);
  const row=rows[0];
  if(row.requestStatus!=="approved")throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_APPROVAL_REQUIRED",409);
  if(row.itcDecision!=="eligible")throw fail("SUPPLIER_INVOICE_ITC_ELIGIBILITY_REVIEW_REQUIRED",409);
  if(!["posted","partially_paid","paid"].includes(row.invoiceStatus))throw fail("SUPPLIER_INVOICE_NOT_POSTED",409);
  if(row.approvalStatus!=="approved")throw fail("SUPPLIER_INVOICE_APPROVAL_REQUIRED",409);
  if(input.postingDate<String(row.invoiceDate).slice(0,10))throw fail("SUPPLIER_INVOICE_ITC_POSTING_DATE_BEFORE_INVOICE",400);
  if([row.requestedBy,row.requestReviewer,row.invoiceCreatedBy,row.itcReviewer,row.rcmReviewer,row.rcmAssessor].includes(userId))throw fail("SUPPLIER_INVOICE_ITC_POSTER_NOT_INDEPENDENT",403);
  const prior=await sequelize.query<any>(`SELECT p.id,p.journal_entry_id AS "journalEntryId",p.journal_number AS "journalNumber",
   p.offset_account_code AS "offsetAccountCode",p.amount_functional_minor::text AS "amountFunctionalMinor",j.status AS "journalStatus"
   FROM finance.supplier_invoice_itc_reversal_postings p
   JOIN finance.journal_entries j ON j.id=p.journal_entry_id AND j.tenant_id=p.tenant_id
   WHERE p.tenant_id=:tenantId AND p.request_id=:requestId`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(prior.length){if(prior[0].journalStatus!=="posted")throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_JOURNAL_REQUIRES_REVIEW",409);if(prior[0].offsetAccountCode!==offsetCode)throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_POSTING_CONFLICT",409);return {...prior[0],replayed:true};}
  const componentRows=[
   ["cgst",String(row.cgstMinor),String(row.lineCgstMinor),"1310"],
   ["sgst",String(row.sgstMinor),String(row.lineSgstMinor),"1320"],
   ["igst",String(row.igstMinor),String(row.lineIgstMinor),"1330"],
   ["cess",String(row.cessMinor),String(row.lineCessMinor),"1340"]
  ] as [string,string,string,string][];
  const converted=componentRows.map(([name,amount,lineAmount,defaultCode])=>({name,amount:BigInt(amount),functional:BigInt(convertItcReversalMinor(amount,String(row.exchangeRate))),defaultCode})).filter(x=>x.amount>0n);
  if(!converted.length)throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_AMOUNT_REQUIRED",409);
  const functionalTotal=converted.reduce((sum,x)=>sum+x.functional,0n);
  if(functionalTotal<=0n)throw fail("SUPPLIER_INVOICE_ITC_REVERSAL_FUNCTIONAL_AMOUNT_INVALID",409);
  const sourceByComponent=new Map<string,string>();
  if(row.reverseCharge){
   if(!row.rcmAssessmentId||row.rcmItcTreatment!=="eligible")throw fail("SUPPLIER_INVOICE_RCM_ITC_ASSESSMENT_REQUIRED",409);
   const evidence=await sequelize.query<any>(`SELECT metadata->'accounts' AS accounts FROM finance.supplier_invoice_rcm_journal_events
    WHERE tenant_id=:tenantId AND assessment_id=:assessmentId AND event_type='journal_posted' ORDER BY created_at DESC LIMIT 1`,
    {replacements:{tenantId,assessmentId:row.rcmAssessmentId},type:QueryTypes.SELECT,transaction:tx});
   if(!evidence.length||!evidence[0].accounts)throw fail("SUPPLIER_INVOICE_RCM_ITC_JOURNAL_REQUIRED",409);
   let mappings:any=evidence[0].accounts;if(typeof mappings==="string")mappings=JSON.parse(mappings);
   for(const x of converted){const code=mappings?.[x.name]?.offsetAccountCode;if(!code)throw fail("SUPPLIER_INVOICE_RCM_ITC_OFFSET_MAPPING_MISSING",409);sourceByComponent.set(x.name,String(code));}
  }else{
   const allComponents=componentRows.map(x=>BigInt(convertItcReversalMinor(x[2],String(row.exchangeRate))));
   const convertedTax=BigInt(convertItcReversalMinor(String(row.lineTaxMinor),String(row.exchangeRate)));
   const componentAccounts=allComponents.reduce((sum,x)=>sum+x,0n)===convertedTax;
   for(const x of converted)sourceByComponent.set(x.name,componentAccounts?x.defaultCode:"1300");
  }
  const sourceCodes=[...new Set([...sourceByComponent.values()])];
  if(sourceCodes.includes(offsetCode))throw fail("SUPPLIER_INVOICE_ITC_ACCOUNT_MAPPING_COLLISION",400);
  const codes=[...new Set([...sourceCodes,offsetCode])];
  const accounts=await sequelize.query<any>(`SELECT code,account_type AS "accountType",is_active AS "isActive" FROM finance.accounts
   WHERE tenant_id=:tenantId AND code IN (:codes)`,
   {replacements:{tenantId,codes},type:QueryTypes.SELECT,transaction:tx});
  const accountMap=new Map(accounts.map((a:any)=>[a.code,a]));
  const offset=accountMap.get(offsetCode);
  if(!offset||!offset.isActive||!["asset","liability","expense"].includes(offset.accountType))throw fail("SUPPLIER_INVOICE_ITC_OFFSET_ACCOUNT_INVALID",400);
  for(const code of sourceCodes){const a=accountMap.get(code);if(!a||!a.isActive||a.accountType!=="asset")throw fail("SUPPLIER_INVOICE_ITC_SOURCE_ACCOUNT_INVALID",409);}
  const credits=new Map<string,bigint>();
  for(const x of converted){const code=sourceByComponent.get(x.name)!;credits.set(code,(credits.get(code)??0n)+x.functional);}
  const lines:any[]=[{accountCode:offsetCode,debitMinor:functionalTotal.toString(),creditMinor:"0",description:"Approved supplier input GST reversal — "+row.reasonCode}];
  for(const [code,amount] of credits){if(amount>0n)lines.push({accountCode:code,debitMinor:"0",creditMinor:amount.toString(),description:"Reverse input GST credit "+code});}
  const journal=await createJournalInTransaction(tx,tenantId,userId,{entryDate:input.postingDate,description:"Supplier invoice ITC reversal "+row.invoiceNumber,reference:"ITC-REV:"+requestId,sourceType:"supplier_invoice_itc_reversal",sourceId:requestId,currencyCode:String(row.functionalCurrency).trim(),lines,post:true});
  const posting=await sequelize.query<any>(`INSERT INTO finance.supplier_invoice_itc_reversal_postings(tenant_id,request_id,invoice_line_id,journal_entry_id,journal_number,posting_date,functional_currency_code,amount_functional_minor,offset_account_code,posted_by,note)
   VALUES(:tenantId,:requestId,:lineId,:journalId,:journalNumber,:date,:currency,:amount,:offset,:userId,:note)
   RETURNING id,posted_at AS "postedAt"`,
   {replacements:{tenantId,requestId,lineId:row.invoiceLineId,journalId:journal.id,journalNumber:journal.journalNumber,date:input.postingDate,currency:row.functionalCurrency,amount:functionalTotal.toString(),offset:offsetCode,userId,note},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_invoice_itc_reversal_posting_events(tenant_id,posting_id,request_id,invoice_line_id,journal_entry_id,actor_user_id,event_type,metadata)
   VALUES(:tenantId,:postingId,:requestId,:lineId,:journalId,:userId,'journal_posted',CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,postingId:posting[0].id,requestId,lineId:row.invoiceLineId,journalId:journal.id,userId,metadata:JSON.stringify({reasonCode:row.reasonCode,postingDate:input.postingDate,functionalCurrency:row.functionalCurrency,amountFunctionalMinor:functionalTotal.toString(),offsetAccountCode:offsetCode,sourceAccountCodes:Object.fromEntries(sourceByComponent),exchangeRate:row.exchangeRate,note})},transaction:tx});
  return {postingId:posting[0].id,requestId,invoiceLineId:row.invoiceLineId,journalEntryId:journal.id,journalNumber:journal.journalNumber,journalStatus:journal.status,postingDate:input.postingDate,functionalCurrencyCode:row.functionalCurrency,amountFunctionalMinor:functionalTotal.toString(),offsetAccountCode:offsetCode,replayed:false};
 });
}

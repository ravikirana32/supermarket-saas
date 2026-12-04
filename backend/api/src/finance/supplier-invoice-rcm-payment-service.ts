import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {postSupplierInvoiceRcmPaymentJournalInTransaction} from "./service.js";
const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
type Allocation={liabilityAccountCode:string;amountMinor:string;assessmentId?:string|null};
function toFunctionalMinor(amount:string,rate:string){
 const [whole,fraction=""]=String(rate).split(".");
 if(!/^[0-9]+$/.test(whole)||!/^[0-9]*$/.test(fraction))throw fail("SUPPLIER_INVOICE_RCM_FX_RATE_INVALID",409);
 const denominator=10n**BigInt(fraction.length),numerator=BigInt(whole)*denominator+BigInt(fraction||"0");
 if(numerator<=0n)throw fail("SUPPLIER_INVOICE_RCM_FX_RATE_INVALID",409);
 return (BigInt(amount)*numerator+denominator/2n)/denominator;
}
function aggregateByCode(allocations:Allocation[]){
 const result=new Map<string,bigint>();
 for(const a of allocations)result.set(a.liabilityAccountCode,(result.get(a.liabilityAccountCode)??0n)+BigInt(a.amountMinor));
 return result;
}
async function validateAssessmentAllocation(tenantId:string,tx:any,allocation:Allocation,additionalAmount=0n){
 if(!allocation.assessmentId)return;
 const rows=await sequelize.query<any>(`SELECT a.id,a.cgst_minor::text AS "cgstMinor",a.sgst_minor::text AS "sgstMinor",
  a.igst_minor::text AS "igstMinor",a.cess_minor::text AS "cessMinor",i.exchange_rate::text AS "exchangeRate",
  l.reverse_charge AS "reverseCharge",r.decision AS "reviewDecision",ev.accounts
  FROM finance.supplier_invoice_rcm_assessments a
  JOIN finance.supplier_invoice_lines l ON l.id=a.invoice_line_id AND l.tenant_id=a.tenant_id
  JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
  JOIN finance.supplier_invoice_rcm_reviews r ON r.tenant_id=l.tenant_id AND r.invoice_line_id=l.id
  LEFT JOIN LATERAL(SELECT metadata->'accounts' AS accounts FROM finance.supplier_invoice_rcm_journal_events
   WHERE tenant_id=a.tenant_id AND assessment_id=a.id AND event_type='journal_posted' ORDER BY created_at DESC LIMIT 1) ev ON true
  WHERE a.tenant_id=:tenantId AND a.id=:assessmentId FOR UPDATE OF a`,
  {replacements:{tenantId,assessmentId:allocation.assessmentId},type:QueryTypes.SELECT,transaction:tx});
 if(!rows.length||!rows[0].reverseCharge||rows[0].reviewDecision!=="applicable"||!rows[0].accounts)throw fail("SUPPLIER_INVOICE_RCM_ASSESSMENT_NOT_PAYABLE",409);
 let accounts:any=rows[0].accounts;if(typeof accounts==="string")accounts=JSON.parse(accounts);
 const head=["cgst","sgst","igst","cess"].find(h=>String(accounts?.[h]?.liabilityAccountCode??"")===allocation.liabilityAccountCode);
 if(!head)throw fail("SUPPLIER_INVOICE_RCM_ASSESSMENT_ACCOUNT_MISMATCH",400);
 const assessed=toFunctionalMinor(String(rows[0][head+"Minor"]),String(rows[0].exchangeRate));
 const prior=await sequelize.query<any>(`SELECT COALESCE(SUM(a.amount_minor),0)::text AS total
  FROM finance.supplier_invoice_rcm_payment_allocations a
  JOIN finance.supplier_invoice_rcm_payment_requests r ON r.id=a.request_id AND r.tenant_id=a.tenant_id
  WHERE a.tenant_id=:tenantId AND a.assessment_id=:assessmentId AND a.liability_account_code=:code
   AND r.status IN ('pending','approved')`,
  {replacements:{tenantId,assessmentId:allocation.assessmentId,code:allocation.liabilityAccountCode},type:QueryTypes.SELECT,transaction:tx});
 if(BigInt(prior[0].total)+additionalAmount>assessed)throw fail("SUPPLIER_INVOICE_RCM_ASSESSMENT_ALLOCATION_EXCEEDS_TAX",409);
}
async function outstandingByCode(tenantId:string,tx:any,codes:string[]){
 const rows=await sequelize.query<any>(`SELECT a.code,COALESCE(SUM(jl.credit_minor-jl.debit_minor),0)::text AS outstanding_minor
  FROM finance.journal_lines jl
  JOIN finance.journal_entries j ON j.id=jl.journal_entry_id AND j.tenant_id=jl.tenant_id
  JOIN finance.accounts a ON a.id=jl.account_id AND a.tenant_id=jl.tenant_id
  WHERE jl.tenant_id=:tenantId AND j.status='posted'
   AND j.source_type IN ('supplier_invoice_rcm','supplier_invoice_rcm_payment')
   AND a.account_type='liability' AND a.code IN (:codes)
  GROUP BY a.code`,
  {replacements:{tenantId,codes},type:QueryTypes.SELECT,transaction:tx});
 return new Map(rows.map((r:any)=>[r.code,BigInt(r.outstanding_minor)]));
}
export async function createSupplierInvoiceRcmPaymentRequest(tenantId:string,userId:string,input:{
 challanReference:string;paymentReference:string;paymentDate:string;bankAccountCode:string;allocations:Allocation[];
}){
 const challan=input.challanReference.trim(),reference=input.paymentReference.trim();
 if(challan.length<4||reference.length<4||!input.allocations.length||input.allocations.length>20)throw fail("SUPPLIER_INVOICE_RCM_PAYMENT_INPUT_INVALID",400);
 if(input.allocations.some(a=>!/^[0-9]{1,14}$/.test(a.amountMinor)||BigInt(a.amountMinor)<=0n||!a.liabilityAccountCode.trim()))throw fail("SUPPLIER_INVOICE_RCM_PAYMENT_ALLOCATION_INVALID",400);
 if(new Set(input.allocations.map(a=>a.liabilityAccountCode+":"+(a.assessmentId??"aggregate"))).size!==input.allocations.length)throw fail("SUPPLIER_INVOICE_RCM_PAYMENT_DUPLICATE_ALLOCATION",400);
 const total=input.allocations.reduce((sum,a)=>sum+BigInt(a.amountMinor),0n);
 return withTenantTransaction(tenantId,async tx=>{
  const settings=await sequelize.query<any>("SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!settings.length)throw fail("FINANCE_NOT_INITIALIZED",409);
  const currency=String(settings[0].functional_currency_code).trim();
  const bank=await sequelize.query<any>("SELECT id FROM finance.accounts WHERE tenant_id=:tenantId AND code=:code AND account_type='asset' AND is_active=true",{replacements:{tenantId,code:input.bankAccountCode},type:QueryTypes.SELECT,transaction:tx});
  if(!bank.length)throw fail("SUPPLIER_INVOICE_RCM_BANK_ACCOUNT_INVALID",400);
  for(const allocation of input.allocations)await validateAssessmentAllocation(tenantId,tx,allocation,BigInt(allocation.amountMinor));
  const codes=[...new Set(input.allocations.map(a=>a.liabilityAccountCode))];
  const liabilityAccounts=await sequelize.query<any>("SELECT code FROM finance.accounts WHERE tenant_id=:tenantId AND code IN (:codes) AND account_type='liability' AND is_active=true",{replacements:{tenantId,codes},type:QueryTypes.SELECT,transaction:tx});
  if(liabilityAccounts.length!==codes.length)throw fail("SUPPLIER_INVOICE_RCM_LIABILITY_ACCOUNT_INVALID",400);
  const outstanding=await outstandingByCode(tenantId,tx,codes);
  for(const [code,amount] of aggregateByCode(input.allocations))if(amount>(outstanding.get(code)??0n))throw fail("SUPPLIER_INVOICE_RCM_PAYMENT_EXCEEDS_OUTSTANDING",409);
  const request=await sequelize.query<any>(`INSERT INTO finance.supplier_invoice_rcm_payment_requests(tenant_id,challan_reference,payment_reference,payment_date,bank_account_code,currency_code,amount_minor,requested_by)
   VALUES(:tenantId,:challan,:reference,:date,:bank,:currency,:amount,:userId)
   RETURNING id,status,amount_minor::text AS "amountMinor",currency_code AS "currencyCode",created_at AS "createdAt"`,
   {replacements:{tenantId,challan,reference,date:input.paymentDate,bank:input.bankAccountCode,currency,amount:total.toString(),userId},type:QueryTypes.SELECT,transaction:tx});
  for(const allocation of input.allocations)await sequelize.query(`INSERT INTO finance.supplier_invoice_rcm_payment_allocations(tenant_id,request_id,liability_account_code,amount_minor,assessment_id)
   VALUES(:tenantId,:requestId,:code,:amount,:assessmentId)`,
   {replacements:{tenantId,requestId:request[0].id,code:allocation.liabilityAccountCode,amount:allocation.amountMinor,assessmentId:allocation.assessmentId??null},transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_invoice_rcm_payment_events(tenant_id,request_id,actor_user_id,event_type,metadata)
   VALUES(:tenantId,:requestId,:userId,'requested',CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,requestId:request[0].id,userId,metadata:JSON.stringify({challanReference:challan,paymentReference:reference,paymentDate:input.paymentDate,bankAccountCode:input.bankAccountCode,currencyCode:currency,amountMinor:total.toString(),allocations:input.allocations})},transaction:tx});
  return request[0];
 });
}
export async function reviewSupplierInvoiceRcmPaymentRequest(tenantId:string,userId:string,requestId:string,input:{decision:"approved"|"rejected";note:string}){
 const note=input.note.trim();if(note.length<5)throw fail("SUPPLIER_INVOICE_RCM_PAYMENT_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const requests=await sequelize.query<any>(`SELECT id,requested_by AS "requestedBy",challan_reference AS "challanReference",
   payment_date::text AS "paymentDate",bank_account_code AS "bankAccountCode",currency_code AS "currencyCode",
   amount_minor::text AS "amountMinor",status
   FROM finance.supplier_invoice_rcm_payment_requests WHERE tenant_id=:tenantId AND id=:requestId FOR UPDATE`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!requests.length)throw fail("SUPPLIER_INVOICE_RCM_PAYMENT_REQUEST_NOT_FOUND",404);
  const r=requests[0];if(r.requestedBy===userId)throw fail("SUPPLIER_INVOICE_RCM_PAYMENT_MAKER_CANNOT_REVIEW",403);
  if(r.status!=="pending")throw fail("SUPPLIER_INVOICE_RCM_PAYMENT_NOT_PENDING",409);
  const allocations=await sequelize.query<any>(`SELECT liability_account_code AS "liabilityAccountCode",amount_minor::text AS "amountMinor",assessment_id AS "assessmentId"
   FROM finance.supplier_invoice_rcm_payment_allocations WHERE tenant_id=:tenantId AND request_id=:requestId ORDER BY liability_account_code FOR UPDATE`,
   {replacements:{tenantId,requestId},type:QueryTypes.SELECT,transaction:tx});
  if(!allocations.length||allocations.reduce((sum:bigint,a:any)=>sum+BigInt(a.amountMinor),0n)!==BigInt(r.amountMinor))throw fail("SUPPLIER_INVOICE_RCM_PAYMENT_ALLOCATION_TOTAL_MISMATCH",409);
  let journal:any=null;
  if(input.decision==="approved"){
   for(const a of allocations)await validateAssessmentAllocation(tenantId,tx,a,0n);
   const outstanding=await outstandingByCode(tenantId,tx,[...new Set(allocations.map((a:any)=>a.liabilityAccountCode))]);
   for(const [code,amount] of aggregateByCode(allocations))if(amount>(outstanding.get(code)??0n))throw fail("SUPPLIER_INVOICE_RCM_PAYMENT_EXCEEDS_OUTSTANDING",409);
   journal=await postSupplierInvoiceRcmPaymentJournalInTransaction(tx,tenantId,userId,{requestId,paymentDate:r.paymentDate,challanReference:r.challanReference,bankAccountCode:r.bankAccountCode,currencyCode:r.currencyCode,allocations});
  }
  await sequelize.query(`UPDATE finance.supplier_invoice_rcm_payment_requests SET status=:status,reviewed_by=:userId,reviewed_at=now(),review_note=:note,journal_entry_id=:journalId
   WHERE tenant_id=:tenantId AND id=:requestId`,
   {replacements:{tenantId,requestId,status:input.decision,userId,note,journalId:journal?.id??null},transaction:tx});
  await sequelize.query(`INSERT INTO finance.supplier_invoice_rcm_payment_events(tenant_id,request_id,actor_user_id,event_type,metadata)
   VALUES(:tenantId,:requestId,:userId,:event,CAST(:metadata AS jsonb))`,
   {replacements:{tenantId,requestId,userId,event:input.decision,metadata:JSON.stringify({note,journalEntryId:journal?.id??null,journalNumber:journal?.journalNumber??null})},transaction:tx});
  return {requestId,status:input.decision,journalEntryId:journal?.id??null,journalNumber:journal?.journalNumber??null};
 });
}
export async function listSupplierInvoiceRcmPaymentRequests(tenantId:string){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT r.id,r.challan_reference AS "challanReference",r.payment_reference AS "paymentReference",
  r.payment_date AS "paymentDate",r.bank_account_code AS "bankAccountCode",r.currency_code AS "currencyCode",
  r.amount_minor::text AS "amountMinor",r.status,r.requested_by AS "requestedBy",r.reviewed_by AS "reviewedBy",
  r.reviewed_at AS "reviewedAt",r.review_note AS "reviewNote",r.journal_entry_id AS "journalEntryId",
  j.journal_number AS "journalNumber",EXISTS(SELECT 1 FROM finance.bank_reconciliation_matches bm WHERE bm.tenant_id=r.tenant_id AND bm.source_type='supplier_invoice_rcm_payment' AND bm.source_id=r.id) AS "bankReconciled",COALESCE(json_agg(json_build_object('liabilityAccountCode',a.liability_account_code,'amountMinor',a.amount_minor::text,'assessmentId',a.assessment_id))
   FILTER(WHERE a.id IS NOT NULL),'[]'::json) AS allocations
  FROM finance.supplier_invoice_rcm_payment_requests r
  LEFT JOIN finance.supplier_invoice_rcm_payment_allocations a ON a.tenant_id=r.tenant_id AND a.request_id=r.id
  LEFT JOIN finance.journal_entries j ON j.tenant_id=r.tenant_id AND j.id=r.journal_entry_id
  WHERE r.tenant_id=:tenantId GROUP BY r.id,j.journal_number ORDER BY r.created_at DESC LIMIT 100`,
  {replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx}));
}

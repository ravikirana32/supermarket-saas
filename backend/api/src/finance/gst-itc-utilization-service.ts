import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {getGstSummary} from "./service.js";
import {listGstReturnAdjustments} from "./gst-return-adjustment-service.js";
const fail=(code:string,statusCode=409)=>Object.assign(new Error(code),{statusCode});
type Head="igst"|"cgst"|"sgst"|"cess";
type Input={from:string;to:string;openingCreditLedger:Record<Head,string>;openingCreditEvidenceReference:string;igstCreditCrossSetoffOrder:"cgst_first"|"sgst_first";igstLiabilityCrossSetoffOrder:"cgst_first"|"sgst_first"};
const heads:Head[]=["igst","cgst","sgst","cess"];
function convertMinor(amount:string,rate:string){
 const [whole,fraction=""]=String(rate).split(".");
 if(!/^[0-9]+$/.test(whole)||!/^[0-9]*$/.test(fraction))throw fail("GST_ITC_FX_RATE_INVALID",409);
 const denominator=10n**BigInt(fraction.length),numerator=BigInt(whole)*denominator+BigInt(fraction||"0");
 if(numerator<=0n)throw fail("GST_ITC_FX_RATE_INVALID",409);
 return (BigInt(amount)*numerator+denominator/2n)/denominator;
}
const total=(x:Record<Head,bigint>)=>heads.reduce((s,h)=>s+x[h],0n);
export async function previewGstItcUtilization(tenantId:string,input:Input){
 if(input.to<input.from||new Date(input.to).getTime()-new Date(input.from).getTime()>366*86400000)throw fail("GST_ITC_UTILIZATION_DATE_RANGE_INVALID",400);
 if(heads.some(h=>!/^[0-9]{1,14}$/.test(input.openingCreditLedger[h]??"")))throw fail("GST_ITC_OPENING_LEDGER_AMOUNT_INVALID",400);
 const evidence=input.openingCreditEvidenceReference.trim();if(evidence.length<4||evidence.length>240)throw fail("GST_ITC_OPENING_LEDGER_EVIDENCE_REQUIRED",400);
 const [settings,summary,eligibleLines,reversals,rcmRows,rcmPayments,adjustments]=await Promise.all([
  withTenantTransaction(tenantId,tx=>sequelize.query<any>("SELECT functional_currency_code FROM finance.tenant_settings WHERE tenant_id=:tenantId",{replacements:{tenantId},type:QueryTypes.SELECT,transaction:tx})),
  getGstSummary(tenantId,{from:input.from,to:input.to}),
  withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT l.cgst_minor::text AS cgst,l.sgst_minor::text AS sgst,l.igst_minor::text AS igst,l.cess_minor::text AS cess,
   i.exchange_rate::text AS rate,i.functional_currency_code AS currency
   FROM finance.supplier_invoice_lines l JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
   JOIN finance.supplier_invoice_itc_reviews r ON r.tenant_id=l.tenant_id AND r.invoice_line_id=l.id
   WHERE l.tenant_id=:tenantId AND l.reverse_charge=false AND r.decision='eligible' AND i.approval_status='approved'
    AND i.status IN ('posted','partially_paid','paid') AND i.invoice_date BETWEEN :from AND :to`,
   {replacements:{tenantId,from:input.from,to:input.to},type:QueryTypes.SELECT,transaction:tx})),
  withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT q.cgst_minor::text AS cgst,q.sgst_minor::text AS sgst,q.igst_minor::text AS igst,q.cess_minor::text AS cess,
   i.exchange_rate::text AS rate,i.functional_currency_code AS currency
   FROM finance.supplier_invoice_itc_reversal_requests q
   JOIN finance.supplier_invoice_lines l ON l.id=q.invoice_line_id AND l.tenant_id=q.tenant_id
   JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
   LEFT JOIN finance.supplier_invoice_itc_reversal_postings p ON p.tenant_id=q.tenant_id AND p.request_id=q.id
   WHERE q.tenant_id=:tenantId AND q.status='approved' AND l.reverse_charge=false
    AND COALESCE(p.posting_date,q.reviewed_at::date,q.created_at::date) BETWEEN :from AND :to`,
   {replacements:{tenantId,from:input.from,to:input.to},type:QueryTypes.SELECT,transaction:tx})),
  withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT a.id AS "assessmentId",a.cgst_minor::text AS cgst,a.sgst_minor::text AS sgst,a.igst_minor::text AS igst,a.cess_minor::text AS cess,
   a.itc_treatment AS "itcTreatment",i.exchange_rate::text AS rate,i.invoice_date::text AS "invoiceDate",ev.accounts
   FROM finance.supplier_invoice_rcm_assessments a
   JOIN finance.supplier_invoice_lines l ON l.id=a.invoice_line_id AND l.tenant_id=a.tenant_id
   JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
   JOIN finance.supplier_invoice_rcm_reviews r ON r.tenant_id=l.tenant_id AND r.invoice_line_id=l.id AND r.decision='applicable'
   LEFT JOIN LATERAL(SELECT metadata->'accounts' AS accounts FROM finance.supplier_invoice_rcm_journal_events
    WHERE tenant_id=a.tenant_id AND assessment_id=a.id AND event_type='journal_posted' ORDER BY created_at DESC LIMIT 1) ev ON true
   WHERE a.tenant_id=:tenantId AND l.reverse_charge=true AND i.status IN ('posted','partially_paid','paid')
    AND (i.invoice_date BETWEEN :from AND :to OR EXISTS(
     SELECT 1 FROM finance.supplier_invoice_rcm_payment_allocations pa
     JOIN finance.supplier_invoice_rcm_payment_requests pr ON pr.id=pa.request_id AND pr.tenant_id=pa.tenant_id
     WHERE pa.tenant_id=a.tenant_id AND pa.assessment_id=a.id AND pr.status='approved' AND pr.payment_date BETWEEN :from AND :to
      AND EXISTS(SELECT 1 FROM finance.bank_reconciliation_matches bm WHERE bm.tenant_id=pr.tenant_id AND bm.source_type='supplier_invoice_rcm_payment' AND bm.source_id=pr.id)))`,
   {replacements:{tenantId,from:input.from,to:input.to},type:QueryTypes.SELECT,transaction:tx})),
  withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT pa.assessment_id AS "assessmentId",pa.liability_account_code AS "liabilityAccountCode",
   pa.amount_minor::text AS "amountMinor",pr.payment_date::text AS "paymentDate",pr.id AS "paymentRequestId"
   FROM finance.supplier_invoice_rcm_payment_allocations pa
   JOIN finance.supplier_invoice_rcm_payment_requests pr ON pr.id=pa.request_id AND pr.tenant_id=pa.tenant_id
   WHERE pa.tenant_id=:tenantId AND pa.assessment_id IS NOT NULL AND pr.status='approved' AND pr.journal_entry_id IS NOT NULL AND pr.payment_date<=:to
    AND EXISTS(SELECT 1 FROM finance.bank_reconciliation_matches bm WHERE bm.tenant_id=pr.tenant_id AND bm.source_type='supplier_invoice_rcm_payment' AND bm.source_id=pr.id)`,
   {replacements:{tenantId,to:input.to},type:QueryTypes.SELECT,transaction:tx})),
  listGstReturnAdjustments(tenantId,{from:input.from,to:input.to})
 ]);
 if(!settings.length)throw fail("FINANCE_NOT_INITIALIZED",409);
 const currency=String(settings[0].functional_currency_code).trim();
 const zero=():Record<Head,bigint>=>({igst:0n,cgst:0n,sgst:0n,cess:0n});
 const opening:Record<Head,bigint>={igst:BigInt(input.openingCreditLedger.igst),cgst:BigInt(input.openingCreditLedger.cgst),sgst:BigInt(input.openingCreditLedger.sgst),cess:BigInt(input.openingCreditLedger.cess)};
 const current=zero(),reversed=zero(),rcmLiability=zero(),rcmEligiblePaid=zero(),rcmEligiblePending=zero();
 for(const row of eligibleLines){
  if(String(row.currency).trim()!==currency)throw fail("GST_ITC_FUNCTIONAL_CURRENCY_MISMATCH",409);
  for(const h of heads)current[h]+=convertMinor(String(row[h]),String(row.rate));
 }
 for(const row of reversals){
  if(String(row.currency).trim()!==currency)throw fail("GST_ITC_REVERSAL_FUNCTIONAL_CURRENCY_MISMATCH",409);
  for(const h of heads)reversed[h]+=convertMinor(String(row[h]),String(row.rate));
 }
 const currentInvoiceDate=(v:any)=>String(v).slice(0,10)>=input.from&&String(v).slice(0,10)<=input.to;
 const bankMatchedRcmPaymentIds=[...new Set(rcmPayments.filter((p:any)=>currentInvoiceDate(p.paymentDate)).map((p:any)=>p.paymentRequestId))];
 const bankMatchedRcmPaymentAllocations=rcmPayments.filter((p:any)=>currentInvoiceDate(p.paymentDate));
 for(const row of rcmRows){
  let accounts:any=row.accounts;if(typeof accounts==="string")accounts=JSON.parse(accounts);
  const invoiceInPeriod=currentInvoiceDate(row.invoiceDate);
  const linkedPayments=rcmPayments.filter((p:any)=>p.assessmentId===row.assessmentId);
  for(const h of heads){
   const assessed=convertMinor(String(row[h]),String(row.rate));
   const liabilityCode=String(accounts?.[h]?.liabilityAccountCode??"");
   const payments=linkedPayments.filter((p:any)=>p.liabilityAccountCode===liabilityCode);
   const paidAll=payments.reduce((v:bigint,p:any)=>v+BigInt(p.amountMinor),0n);
   const paidCurrent=payments.filter((p:any)=>currentInvoiceDate(p.paymentDate)).reduce((v:bigint,p:any)=>v+BigInt(p.amountMinor),0n);
   const outstanding=assessed>paidAll?assessed-paidAll:0n;
   if(invoiceInPeriod)rcmLiability[h]+=outstanding;
   if(row.itcTreatment==="eligible"){
    rcmEligiblePaid[h]+=paidCurrent<assessed?paidCurrent:assessed;
    if(invoiceInPeriod)rcmEligiblePending[h]+=outstanding;
   }
  }
 }
 const approved=adjustments.filter((x:any)=>x.status==="approved"),pending=adjustments.filter((x:any)=>x.status==="pending");
 const inputAdjustments=zero(),outputAdjustments=zero();
 for(const a of approved){const target=a.taxSide==="input"?inputAdjustments:outputAdjustments;for(const h of heads)target[h]+=BigInt(a[h+"Minor"]??"0")*(a.direction==="increase"?1n:-1n);}
 const credit=zero(),liability:Record<Head,bigint>={igst:BigInt(summary.outward.igstMinor),cgst:BigInt(summary.outward.cgstMinor),sgst:BigInt(summary.outward.sgstMinor),cess:BigInt(summary.outward.cessMinor)};
 for(const h of heads){
  const available=opening[h]+current[h]-reversed[h]+inputAdjustments[h]+rcmEligiblePaid[h];
  if(available<0n)throw fail("GST_ITC_REVERSALS_EXCEED_AVAILABLE_CREDIT_"+h.toUpperCase(),409);
  credit[h]=available;
  liability[h]+=outputAdjustments[h];
  if(liability[h]<0n)throw fail("GST_OUTPUT_ADJUSTMENTS_EXCEED_LIABILITY_"+h.toUpperCase(),409);
 }
 const allocations:Record<string,string>={};
 const use=(creditHead:Head,liabilityHead:Head,label:string)=>{
  const amount=credit[creditHead]<liability[liabilityHead]?credit[creditHead]:liability[liabilityHead];
  credit[creditHead]-=amount;liability[liabilityHead]-=amount;allocations[label]=amount.toString();
 };
 use("igst","igst","igstCreditToIgstLiability");
 const cross=input.igstCreditCrossSetoffOrder==="sgst_first"?["sgst","cgst"]:["cgst","sgst"];
 for(const h of cross)use("igst",h as Head,"igstCreditTo"+(h==="cgst"?"Cgst":"Sgst")+"Liability");
 use("cgst","cgst","cgstCreditToCgstLiability");use("sgst","sgst","sgstCreditToSgstLiability");
 const liabilityCross=input.igstLiabilityCrossSetoffOrder==="sgst_first"?["sgst","cgst"]:["cgst","sgst"];
 for(const h of liabilityCross)use(h as Head,"igst",h+"CreditToIgstLiability");
 use("cess","cess","cessCreditToCessLiability");
 const normalCash=total(liability),rcmCash=total(rcmLiability);
 return {from:input.from,to:input.to,classification:"preliminary_gstr3b_itc_utilization_preview_not_gstn_validated_or_filed",
  ruleVersion:"gst-portal-gstr3b-utilization-guidance-2026-01",ruleSourceReferences:["CBIC CGST Act 2017 Section 49A","GST Portal GSTR-3B guide: payment of tax and ITC utilization"],functionalCurrencyCode:currency,igstCreditCrossSetoffOrder:input.igstCreditCrossSetoffOrder,igstLiabilityCrossSetoffOrder:input.igstLiabilityCrossSetoffOrder,
  openingCreditEvidenceReference:evidence,
  eligibleSupplierInvoiceItc:{lineCount:eligibleLines.length,components:Object.fromEntries(heads.map(h=>[h,current[h].toString()])),totalMinor:total(current).toString()},
  approvedItcReversals:{requestCount:reversals.length,components:Object.fromEntries(heads.map(h=>[h,reversed[h].toString()])),totalMinor:total(reversed).toString()},
  approvedReturnAdjustments:{count:approved.length,inputComponents:Object.fromEntries(heads.map(h=>[h,inputAdjustments[h].toString()])),outputComponents:Object.fromEntries(heads.map(h=>[h,outputAdjustments[h].toString()])),pendingCount:pending.length},
  availableItcBeforeSetoff:Object.fromEntries(heads.map(h=>[h,(opening[h]+current[h]-reversed[h]+inputAdjustments[h]+rcmEligiblePaid[h]).toString()])),
  outputLiabilityBeforeSetoff:Object.fromEntries(heads.map(h=>[h,(BigInt(summary.outward[h+"Minor"])+outputAdjustments[h]).toString()])),
  setoffAllocations:allocations,remainingLiabilityAfterSetoff:Object.fromEntries(heads.map(h=>[h,liability[h].toString()])),
  unusedItcAfterSetoff:Object.fromEntries(heads.map(h=>[h,credit[h].toString()])),
  rcmEligibleItcIncluded:{components:Object.fromEntries(heads.map(h=>[h,rcmEligiblePaid[h].toString()])),totalMinor:total(rcmEligiblePaid).toString(),bankMatchedPaymentRequestCount:bankMatchedRcmPaymentIds.length,bankMatchedAllocationCount:bankMatchedRcmPaymentAllocations.length},
  rcmCashOnlyLiability:{components:Object.fromEntries(heads.map(h=>[h,rcmLiability[h].toString()])),totalMinor:rcmCash.toString()},
  rcmEligibleItcNotIncluded:{components:Object.fromEntries(heads.map(h=>[h,rcmEligiblePending[h].toString()])),totalMinor:total(rcmEligiblePending).toString(),reason:"Eligible RCM assessment amounts not yet covered by approved, assessment-linked and bank-matched payment allocations"},
  cashRequiredBeforeCashLedgerBalance:{normalOutputTaxRemainingMinor:normalCash.toString(),rcmCashOnlyMinor:rcmCash.toString(),totalMinor:(normalCash+rcmCash).toString()},
  limitations:["Opening electronic credit ledger balances are user-entered and must match the GST portal","Only approved non-RCM supplier ITC reviews are included; RCM ITC is included only to the extent of approved, assessment-linked and bank-matched RCM tax payments","Settlement-fee ITC, imports/bill-of-entry credits and other non-supplier-invoice credits are not included","RCM liability is treated as cash-only; prior-period unpaid RCM liability is not carried forward unless entered in opening liability evidence; section 9(5) e-commerce liability is not separately computed","Interest, late fee, negative liability statement balances, refunds, cash-ledger balances and all other statutory adjustments are not included","No GSTN validation, authentication, filing or payment is performed"]};
}

export async function createGstItcUtilizationPreviewRequest(tenantId:string,userId:string,input:Input & {idempotencyKey:string}){
 const key=input.idempotencyKey.trim();if(key.length<8||key.length>160)throw fail("GST_ITC_UTILIZATION_IDEMPOTENCY_KEY_INVALID",400);
 const snapshot=await previewGstItcUtilization(tenantId,input);
 const snapshotJson=JSON.stringify(snapshot),snapshotSha=createHash("sha256").update(snapshotJson).digest("hex");
 const fingerprint=createHash("sha256").update(JSON.stringify({from:input.from,to:input.to,snapshotSha})).digest("hex");
 return withTenantTransaction(tenantId,async tx=>{
  const existing=await sequelize.query<any>("SELECT id,request_fingerprint AS \"requestFingerprint\",snapshot_sha256 AS \"snapshotSha256\",status FROM finance.gst_itc_utilization_previews WHERE tenant_id=:tenantId AND idempotency_key=:key FOR UPDATE",{replacements:{tenantId,key},type:QueryTypes.SELECT,transaction:tx});
  if(existing.length){if(existing[0].requestFingerprint!==fingerprint)throw fail("GST_ITC_UTILIZATION_IDEMPOTENCY_CONFLICT",409);return {...existing[0],replayed:true,snapshot};}
  const rows=await sequelize.query<any>(`INSERT INTO finance.gst_itc_utilization_previews(tenant_id,from_date,to_date,functional_currency_code,snapshot_json,snapshot_sha256,opening_credit_evidence_reference,idempotency_key,request_fingerprint,requested_by)
   VALUES(:tenantId,:from,:to,:currency,CAST(:snapshot AS jsonb),:sha,:evidence,:key,:fingerprint,:userId)
   RETURNING id,from_date AS "from",to_date AS "to",functional_currency_code AS "functionalCurrencyCode",snapshot_sha256 AS "snapshotSha256",status,created_at AS "createdAt"`,
   {replacements:{tenantId,from:input.from,to:input.to,currency:snapshot.functionalCurrencyCode,snapshot:snapshotJson,sha:snapshotSha,evidence:input.openingCreditEvidenceReference.trim(),key,fingerprint,userId},type:QueryTypes.SELECT,transaction:tx});
  await sequelize.query("INSERT INTO finance.gst_itc_utilization_preview_events(tenant_id,preview_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,'created',CAST(:metadata AS jsonb))",
   {replacements:{tenantId,id:rows[0].id,userId,metadata:JSON.stringify({from:input.from,to:input.to,snapshotSha256:snapshotSha,ruleVersion:snapshot.ruleVersion})},transaction:tx});
  return {...rows[0],replayed:false,snapshot};
 });
}
export async function listGstItcUtilizationPreviewRequests(tenantId:string,input:{from?:string;to?:string;status?:"pending_review"|"approved"|"rejected"}={}){
 return withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT id,from_date AS "from",to_date AS "to",functional_currency_code AS "functionalCurrencyCode",
 snapshot_json AS snapshot,snapshot_sha256 AS "snapshotSha256",opening_credit_evidence_reference AS "openingCreditEvidenceReference",
 status,requested_by AS "requestedBy",reviewed_by AS "reviewedBy",reviewed_at AS "reviewedAt",review_note AS "reviewNote",created_at AS "createdAt"
 FROM finance.gst_itc_utilization_previews WHERE tenant_id=:tenantId
 AND (:fromDate IS NULL OR from_date>=CAST(:fromDate AS date)) AND (:toDate IS NULL OR to_date<=CAST(:toDate AS date))
 AND (:status IS NULL OR status=:status) ORDER BY created_at DESC LIMIT 100`,
 {replacements:{tenantId,fromDate:input.from??null,toDate:input.to??null,status:input.status??null},type:QueryTypes.SELECT,transaction:tx}));
}
export async function reviewGstItcUtilizationPreviewRequest(tenantId:string,userId:string,id:string,input:{decision:"approved"|"rejected";note:string}){
 if(input.note.trim().length<5)throw fail("GST_ITC_UTILIZATION_REVIEW_NOTE_REQUIRED",400);
 return withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>("SELECT id,requested_by AS \"requestedBy\",status,snapshot_sha256 AS \"snapshotSha256\" FROM finance.gst_itc_utilization_previews WHERE tenant_id=:tenantId AND id=:id FOR UPDATE",{replacements:{tenantId,id},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw fail("GST_ITC_UTILIZATION_PREVIEW_NOT_FOUND",404);
  if(rows[0].requestedBy===userId)throw fail("GST_ITC_UTILIZATION_MAKER_CANNOT_REVIEW",403);
  if(rows[0].status!=="pending_review")throw fail("GST_ITC_UTILIZATION_PREVIEW_NOT_PENDING",409);
  await sequelize.query("UPDATE finance.gst_itc_utilization_previews SET status=:decision,reviewed_by=:userId,reviewed_at=now(),review_note=:note,updated_at=now() WHERE tenant_id=:tenantId AND id=:id",
   {replacements:{tenantId,id,userId,decision:input.decision,note:input.note.trim()},transaction:tx});
  await sequelize.query("INSERT INTO finance.gst_itc_utilization_preview_events(tenant_id,preview_id,actor_user_id,event_type,metadata) VALUES(:tenantId,:id,:userId,:event,CAST(:metadata AS jsonb))",
   {replacements:{tenantId,id,userId,event:input.decision,metadata:JSON.stringify({note:input.note.trim(),snapshotSha256:rows[0].snapshotSha256})},transaction:tx});
  return {previewId:id,status:input.decision,snapshotSha256:rows[0].snapshotSha256};
 });
}

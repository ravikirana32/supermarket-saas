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
 const [settings,summary,eligibleLines,reversals,rcmRows,adjustments]=await Promise.all([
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
  withTenantTransaction(tenantId,tx=>sequelize.query<any>(`SELECT a.cgst_minor::text AS cgst,a.sgst_minor::text AS sgst,a.igst_minor::text AS igst,a.cess_minor::text AS cess,
   a.itc_treatment AS "itcTreatment",i.exchange_rate::text AS rate
   FROM finance.supplier_invoice_rcm_assessments a
   JOIN finance.supplier_invoice_lines l ON l.id=a.invoice_line_id AND l.tenant_id=a.tenant_id
   JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
   JOIN finance.supplier_invoice_rcm_reviews r ON r.tenant_id=l.tenant_id AND r.invoice_line_id=l.id AND r.decision='applicable'
   WHERE a.tenant_id=:tenantId AND i.status IN ('posted','partially_paid','paid') AND i.invoice_date BETWEEN :from AND :to`,
   {replacements:{tenantId,from:input.from,to:input.to},type:QueryTypes.SELECT,transaction:tx})),
  listGstReturnAdjustments(tenantId,{from:input.from,to:input.to})
 ]);
 if(!settings.length)throw fail("FINANCE_NOT_INITIALIZED",409);
 const currency=String(settings[0].functional_currency_code).trim();
 const zero=():Record<Head,bigint>=>({igst:0n,cgst:0n,sgst:0n,cess:0n});
 const opening:Record<Head,bigint>={igst:BigInt(input.openingCreditLedger.igst),cgst:BigInt(input.openingCreditLedger.cgst),sgst:BigInt(input.openingCreditLedger.sgst),cess:BigInt(input.openingCreditLedger.cess)};
 const current=zero(),reversed=zero(),rcmLiability=zero(),rcmEligibleExcluded=zero();
 for(const row of eligibleLines){
  if(String(row.currency).trim()!==currency)throw fail("GST_ITC_FUNCTIONAL_CURRENCY_MISMATCH",409);
  for(const h of heads)current[h]+=convertMinor(String(row[h]),String(row.rate));
 }
 for(const row of reversals){
  if(String(row.currency).trim()!==currency)throw fail("GST_ITC_REVERSAL_FUNCTIONAL_CURRENCY_MISMATCH",409);
  for(const h of heads)reversed[h]+=convertMinor(String(row[h]),String(row.rate));
 }
 for(const row of rcmRows){
  for(const h of heads){const amount=convertMinor(String(row[h]),String(row.rate));rcmLiability[h]+=amount;if(row.itcTreatment==="eligible")rcmEligibleExcluded[h]+=amount;}
 }
 const approved=adjustments.filter((x:any)=>x.status==="approved"),pending=adjustments.filter((x:any)=>x.status==="pending");
 const inputAdjustments=zero(),outputAdjustments=zero();
 for(const a of approved){const target=a.taxSide==="input"?inputAdjustments:outputAdjustments;for(const h of heads)target[h]+=BigInt(a[h+"Minor"]??"0")*(a.direction==="increase"?1n:-1n);}
 const credit=zero(),liability:Record<Head,bigint>={igst:BigInt(summary.outward.igstMinor),cgst:BigInt(summary.outward.cgstMinor),sgst:BigInt(summary.outward.sgstMinor),cess:BigInt(summary.outward.cessMinor)};
 for(const h of heads){
  const available=opening[h]+current[h]-reversed[h]+inputAdjustments[h];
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
  availableItcBeforeSetoff:Object.fromEntries(heads.map(h=>[h,(opening[h]+current[h]-reversed[h]+inputAdjustments[h]).toString()])),
  outputLiabilityBeforeSetoff:Object.fromEntries(heads.map(h=>[h,(BigInt(summary.outward[h+"Minor"])+outputAdjustments[h]).toString()])),
  setoffAllocations:allocations,remainingLiabilityAfterSetoff:Object.fromEntries(heads.map(h=>[h,liability[h].toString()])),
  unusedItcAfterSetoff:Object.fromEntries(heads.map(h=>[h,credit[h].toString()])),
  rcmCashOnlyLiability:{components:Object.fromEntries(heads.map(h=>[h,rcmLiability[h].toString()])),totalMinor:rcmCash.toString()},
  rcmEligibleItcNotIncluded:{components:Object.fromEntries(heads.map(h=>[h,rcmEligibleExcluded[h].toString()])),totalMinor:total(rcmEligibleExcluded).toString(),reason:"Excluded until tax payment and eligible credit evidence are independently verified"},
  cashRequiredBeforeCashLedgerBalance:{normalOutputTaxRemainingMinor:normalCash.toString(),rcmCashOnlyMinor:rcmCash.toString(),totalMinor:(normalCash+rcmCash).toString()},
  limitations:["Opening electronic credit ledger balances are user-entered and must match the GST portal","Only approved non-RCM supplier ITC reviews are included; RCM ITC is shown separately and excluded pending payment verification","Settlement-fee ITC, imports/bill-of-entry credits and other non-supplier-invoice credits are not included","RCM liability is treated as cash-only; section 9(5) e-commerce liability is not separately computed","Interest, late fee, negative liability statement balances, refunds, cash-ledger balances and all other statutory adjustments are not included","No GSTN validation, authentication, filing or payment is performed"]};
}

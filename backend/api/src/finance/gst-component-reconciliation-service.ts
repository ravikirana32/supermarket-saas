import {getGstSummary,getGstInputTaxExceptions,getGstPurchaseHsnSummary,getGstHsnClassificationCoverage} from "./service.js";
import {listSupplierInvoiceRcmReviewQueue} from "./supplier-invoice-rcm-review-service.js";
import {listSupplierInvoiceRcmPaymentRequests} from "./supplier-invoice-rcm-payment-service.js";
import {listSupplierInvoiceItcReversalRequests} from "./supplier-invoice-itc-reversal-service.js";
import {listGstReturnAdjustments} from "./gst-return-adjustment-service.js";
const fail=(code:string,statusCode=400)=>Object.assign(new Error(code),{statusCode});
const sum=(items:any[],field:string)=>items.reduce((total,item)=>total+BigInt(item[field]??"0"),0n).toString();
export async function getGstComponentReconciliation(tenantId:string,input:{from:string;to:string}){
 if(input.to<input.from)throw fail("INVALID_DATE_RANGE",400);
 const from=new Date(input.from+"T00:00:00Z").getTime(),to=new Date(input.to+"T00:00:00Z").getTime();
 if(!Number.isFinite(from)||!Number.isFinite(to)||to-from>366*86400000)throw fail("GST_COMPONENT_RECONCILIATION_MAX_RANGE_366_DAYS",400);
 const [summary,inputExceptions,purchaseHsn,hsnCoverage,rcmQueue,rcmPayments,itcReversals,returnAdjustments]=await Promise.all([
  getGstSummary(tenantId,{from:input.from,to:input.to}),
  getGstInputTaxExceptions(tenantId,{from:input.from,to:input.to}),
  getGstPurchaseHsnSummary(tenantId,{from:input.from,to:input.to}),
  getGstHsnClassificationCoverage(tenantId,{from:input.from,to:input.to}),
  listSupplierInvoiceRcmReviewQueue(tenantId),
  listSupplierInvoiceRcmPaymentRequests(tenantId),
  listSupplierInvoiceItcReversalRequests(tenantId),
  listGstReturnAdjustments(tenantId,{from:input.from,to:input.to})
 ]);
 const inPeriodRcm=rcmQueue.filter((x:any)=>String(x.invoiceDate).slice(0,10)>=input.from&&String(x.invoiceDate).slice(0,10)<=input.to);
 const assessed=inPeriodRcm.filter((x:any)=>Boolean(x.assessmentId));
 const rcmComponents={cgstMinor:sum(assessed,"assessedCgstMinor"),sgstMinor:sum(assessed,"assessedSgstMinor"),
  igstMinor:sum(assessed,"assessedIgstMinor"),cessMinor:sum(assessed,"assessedCessMinor"),totalTaxMinor:sum(assessed,"assessedTotalTaxMinor")};
 const eligible=assessed.filter((x:any)=>x.itcTreatment==="eligible"),ineligible=assessed.filter((x:any)=>x.itcTreatment==="ineligible");
 const periodPayments=rcmPayments.filter((x:any)=>x.status==="approved"&&String(x.paymentDate).slice(0,10)>=input.from&&String(x.paymentDate).slice(0,10)<=input.to);
 const bankMatchedPeriodPayments=periodPayments.filter((x:any)=>x.bankReconciled);
 const linkedBankMatchedPeriodPayments=bankMatchedPeriodPayments.filter((x:any)=>(x.allocations??[]).some((a:any)=>Boolean(a.assessmentId)));
 const unlinkedBankMatchedPeriodPayments=bankMatchedPeriodPayments.filter((x:any)=>(x.allocations??[]).every((a:any)=>!a.assessmentId));
 const rcmPaymentEvidence={approvedPaymentCount:periodPayments.length,bankMatchedPaymentCount:bankMatchedPeriodPayments.length,
  bankMatchedPaymentMinor:sum(bankMatchedPeriodPayments,"amountMinor"),assessmentLinkedBankMatchedCount:linkedBankMatchedPeriodPayments.length,
  aggregateOnlyBankMatchedCount:unlinkedBankMatchedPeriodPayments.length,
  assessmentLinkedAllocationCount:bankMatchedPeriodPayments.reduce((n:number,x:any)=>n+(x.allocations??[]).filter((a:any)=>Boolean(a.assessmentId)).length,0)};


 const periodReversals=itcReversals.filter((x:any)=>{const d=String(x.postingId?x.postingDate:x.invoiceDate).slice(0,10);return d>=input.from&&d<=input.to;});
 const postedReversals=periodReversals.filter((x:any)=>Boolean(x.postingId));
 const approvedUnpostedReversals=periodReversals.filter((x:any)=>x.status==="approved"&&!x.postingId);
 const pendingReversals=periodReversals.filter((x:any)=>x.status==="pending");
 const reversalOffsetAccounts=[...new Set(postedReversals.map((x:any)=>String(x.offsetAccountCode)))];
 const postedReversalByOffsetAccount:Record<string,string>={};
 for(const code of reversalOffsetAccounts)postedReversalByOffsetAccount[code]=sum(postedReversals.filter((x:any)=>x.offsetAccountCode===code),"amountFunctionalMinor");
 const itcReversalAccounting={requestCount:periodReversals.length,postedCount:postedReversals.length,
  approvedUnpostedCount:approvedUnpostedReversals.length,pendingCount:pendingReversals.length,
  rejectedCount:periodReversals.filter((x:any)=>x.status==="rejected").length,
  postedFunctionalMinor:sum(postedReversals,"amountFunctionalMinor"),
  functionalCurrencyCode:postedReversals[0]?.functionalCurrencyCode??null,
  postedByOffsetAccount:postedReversalByOffsetAccount,
  postedJournals:postedReversals.map((x:any)=>({requestId:x.id,invoiceNumber:x.invoiceNumber,reasonCode:x.reasonCode,
   journalEntryId:x.journalEntryId,journalNumber:x.journalNumber,postingDate:x.postingDate,
   amountFunctionalMinor:x.amountFunctionalMinor,functionalCurrencyCode:x.functionalCurrencyCode,offsetAccountCode:x.offsetAccountCode}))};

 const itcTreatmentSummary={eligibleTaxMinor:purchaseHsn.groups.filter((x:any)=>x.itcTreatment==="eligible").reduce((v:bigint,x:any)=>v+BigInt(x.taxMinor),0n).toString(),
  ineligibleTaxMinor:purchaseHsn.groups.filter((x:any)=>x.itcTreatment==="ineligible").reduce((v:bigint,x:any)=>v+BigInt(x.taxMinor),0n).toString(),
  blockedTaxMinor:purchaseHsn.groups.filter((x:any)=>x.itcTreatment==="blocked").reduce((v:bigint,x:any)=>v+BigInt(x.taxMinor),0n).toString(),
  pendingReviewTaxMinor:purchaseHsn.groups.filter((x:any)=>x.itcTreatment==="pending_review").reduce((v:bigint,x:any)=>v+BigInt(x.taxMinor),0n).toString(),
  approvedReversalMinor:purchaseHsn.groups.reduce((v:bigint,x:any)=>v+BigInt(x.approvedItcReversalMinor??"0"),0n).toString(),
  pendingReversalMinor:purchaseHsn.groups.reduce((v:bigint,x:any)=>v+BigInt(x.pendingItcReversalMinor??"0"),0n).toString(),
  netEligibleTaxMinor:purchaseHsn.groups.reduce((v:bigint,x:any)=>v+BigInt(x.netEligibleItcMinor??"0"),0n).toString()};
 const approvedAdjustments=returnAdjustments.filter((x:any)=>x.status==="approved");
 const outputAdjustments=approvedAdjustments.filter((x:any)=>x.taxSide==="output"),inputAdjustments=approvedAdjustments.filter((x:any)=>x.taxSide==="input");
 const increaseAdjustments=approvedAdjustments.filter((x:any)=>x.direction==="increase");
 const decreaseAdjustments=approvedAdjustments.filter((x:any)=>x.direction==="decrease");
 const returnAdjustmentSummary={currencyCode:approvedAdjustments[0]?.currencyCode??null,
  totalCount:returnAdjustments.length,approvedCount:approvedAdjustments.length,
  pendingCount:returnAdjustments.filter((x:any)=>x.status==="pending").length,
  rejectedCount:returnAdjustments.filter((x:any)=>x.status==="rejected").length,
  approvedIncreaseTaxableMinor:sum(increaseAdjustments,"taxableMinor"),approvedDecreaseTaxableMinor:sum(decreaseAdjustments,"taxableMinor"),
  approvedIncreaseTaxMinor:sum(increaseAdjustments,"taxMinor"),approvedDecreaseTaxMinor:sum(decreaseAdjustments,"taxMinor"),
  netApprovedTaxAdjustmentMinor:(BigInt(sum(increaseAdjustments,"taxMinor"))-BigInt(sum(decreaseAdjustments,"taxMinor"))).toString(),
  approvedOutputTaxAdjustmentMinor:(BigInt(sum(outputAdjustments.filter((x:any)=>x.direction==="increase"),"taxMinor"))-BigInt(sum(outputAdjustments.filter((x:any)=>x.direction==="decrease"),"taxMinor"))).toString(),
  approvedInputTaxAdjustmentMinor:(BigInt(sum(inputAdjustments.filter((x:any)=>x.direction==="increase"),"taxMinor"))-BigInt(sum(inputAdjustments.filter((x:any)=>x.direction==="decrease"),"taxMinor"))).toString(),
  items:returnAdjustments};
 const output=summary.outward,inputTax=summary.inward;
 const componentDifferenceBeforeEligibilityAndRcm={
  cgstMinor:(BigInt(output.cgstMinor)-BigInt(inputTax.cgstMinor)).toString(),
  sgstMinor:(BigInt(output.sgstMinor)-BigInt(inputTax.sgstMinor)).toString(),
  igstMinor:(BigInt(output.igstMinor)-BigInt(inputTax.igstMinor)).toString(),
  cessMinor:(BigInt(output.cessMinor)-BigInt(inputTax.cessMinor)).toString()
 };
 return {from:input.from,to:input.to,classification:"preliminary_component_reconciliation_not_final_tax_payable_or_statutory_return",
  outputTax:{cgstMinor:output.cgstMinor,sgstMinor:output.sgstMinor,igstMinor:output.igstMinor,cessMinor:output.cessMinor,totalTaxMinor:output.outputTaxMinor},
  supplierInputTax:{cgstMinor:inputTax.cgstMinor,sgstMinor:inputTax.sgstMinor,igstMinor:inputTax.igstMinor,cessMinor:inputTax.cessMinor,totalTaxMinor:inputTax.inputTaxMinor,itcTreatmentSummary},
  componentDifferenceBeforeEligibilityAndRcm,
  itcReversalAccounting,
  returnAdjustments:returnAdjustmentSummary,
  rcm:{flaggedLineCount:inPeriodRcm.length,assessedLineCount:assessed.length,unassessedApplicableLineCount:inPeriodRcm.filter((x:any)=>x.decision==="applicable"&&!x.assessmentId).length,
   assessedComponents:rcmComponents,eligibleItcAssessedMinor:sum(eligible,"assessedTotalTaxMinor"),ineligibleItcAssessedMinor:sum(ineligible,"assessedTotalTaxMinor"),
   approvedPaymentCount:periodPayments.length,approvedPaymentMinor:sum(periodPayments,"amountMinor"),paymentEvidence:rcmPaymentEvidence},
  controls:{inputTaxComponentExceptionCount:inputExceptions.exceptionCount,unclassifiedPurchaseHsnGroups:purchaseHsn.groups.filter((x:any)=>x.hsnSacCode==null).length,
   outwardHsnCoverage:hsnCoverage.groups},
  limitations:["Does not decide legal ITC eligibility or statutory set-off order","RCM assessment amounts are finance-entered evidence, not government-verified rates","Approved RCM payments are bank-reconcilable internal records, not GSTN challan verification","Approved ITC reversals without a posted journal are reported separately and are not included in posted journal totals","Does not include all statutory credit/debit note, amendment, reverse-charge and other return adjustments","Not a GSTN-validated or filed return"]};
}

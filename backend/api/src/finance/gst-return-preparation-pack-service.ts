import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {getGstSummary,getGstRateSummary,getGstPurchaseHsnSummary,getGstInputTaxExceptions,getGstHsnClassificationCoverage} from "./service.js";
import {listSupplierInvoiceRcmReviewQueue} from "./supplier-invoice-rcm-review-service.js";
import {listSupplierInvoiceItcReviewQueue} from "./supplier-invoice-itc-review-service.js";
import {listSupplierInvoiceItcReversalRequests} from "./supplier-invoice-itc-reversal-service.js";
import {listGstReturnAdjustments} from "./gst-return-adjustment-service.js";
import {listSupplierInvoiceRcmPaymentRequests} from "./supplier-invoice-rcm-payment-service.js";
import {getGstHsnSacCatalogueValidation,getGstPurchaseHsnSacCatalogueValidation} from "./gst-hsn-sac-catalogue-service.js";
import {listGstItcUtilizationPreviewRequests} from "./gst-itc-utilization-service.js";
import {listGstReturnOpeningBalanceEvidence} from "./gst-return-opening-balance-service.js";
const fail=(code:string,statusCode=400)=>Object.assign(new Error(code),{statusCode});
export async function exportGstReturnPreparationPack(tenantId:string,userId:string,input:{from:string;to:string}){
 if(input.to<input.from)throw fail("INVALID_DATE_RANGE",400);
 const from=new Date(input.from+"T00:00:00Z").getTime(),to=new Date(input.to+"T00:00:00Z").getTime();
 if(!Number.isFinite(from)||!Number.isFinite(to)||to-from>366*86400000)throw fail("GST_RETURN_PREPARATION_MAX_RANGE_366_DAYS",400);
 const [gstSummary,outwardHsnRateSummary,purchaseHsnSummary,inputTaxExceptions,outwardHsnCoverage,rcmQueue,itcQueue,itcReversals,returnAdjustments,rcmPaymentRequests,hsnSacCatalogueValidation,purchaseHsnSacCatalogueValidation,itcUtilizationPreviewRequests,openingBalanceEvidence]=await Promise.all([
  getGstSummary(tenantId,{from:input.from,to:input.to}),
  getGstRateSummary(tenantId,{from:input.from,to:input.to}),
  getGstPurchaseHsnSummary(tenantId,{from:input.from,to:input.to}),
  getGstInputTaxExceptions(tenantId,{from:input.from,to:input.to}),
  getGstHsnClassificationCoverage(tenantId,{from:input.from,to:input.to}),
  listSupplierInvoiceRcmReviewQueue(tenantId),
  listSupplierInvoiceItcReviewQueue(tenantId),
  listSupplierInvoiceItcReversalRequests(tenantId),
  listGstReturnAdjustments(tenantId,{from:input.from,to:input.to}),
  listSupplierInvoiceRcmPaymentRequests(tenantId),
  getGstHsnSacCatalogueValidation(tenantId,{from:input.from,to:input.to}),
  getGstPurchaseHsnSacCatalogueValidation(tenantId,{from:input.from,to:input.to}),
  listGstItcUtilizationPreviewRequests(tenantId,{from:input.from,to:input.to,status:"approved"}),
  listGstReturnOpeningBalanceEvidence(tenantId,{status:"approved"})
 ]);
 const rcmItems=rcmQueue.filter((x:any)=>String(x.invoiceDate).slice(0,10)>=input.from&&String(x.invoiceDate).slice(0,10)<=input.to);
 const itcItems=itcQueue.filter((x:any)=>String(x.invoiceDate).slice(0,10)>=input.from&&String(x.invoiceDate).slice(0,10)<=input.to);
 const itcReversalItems=itcReversals.filter((x:any)=>{const d=String(x.postingId?x.postingDate:x.invoiceDate).slice(0,10);return d>=input.from&&d<=input.to;});
 const rcmPaymentItems=rcmPaymentRequests.filter((x:any)=>String(x.paymentDate).slice(0,10)>=input.from&&String(x.paymentDate).slice(0,10)<=input.to);
 const postedItcReversals=itcReversalItems.filter((x:any)=>Boolean(x.postingId));
 const approvedUnpostedItcReversals=itcReversalItems.filter((x:any)=>x.status==="approved"&&!x.postingId);
 const pendingItcReversals=itcReversalItems.filter((x:any)=>x.status==="pending");
 const itcReversalAccounting={postedCount:postedItcReversals.length,approvedUnpostedCount:approvedUnpostedItcReversals.length,pendingCount:pendingItcReversals.length,
  postedFunctionalMinor:postedItcReversals.reduce((v:bigint,x:any)=>v+BigInt(x.amountFunctionalMinor??"0"),0n).toString(),
  functionalCurrencyCode:postedItcReversals[0]?.functionalCurrencyCode??null,
  postedJournals:postedItcReversals.map((x:any)=>({requestId:x.id,invoiceNumber:x.invoiceNumber,reasonCode:x.reasonCode,journalNumber:x.journalNumber,postingDate:x.postingDate,amountFunctionalMinor:x.amountFunctionalMinor,functionalCurrencyCode:x.functionalCurrencyCode,offsetAccountCode:x.offsetAccountCode}))};
 const unclassifiedOutwardHsnLines=outwardHsnCoverage.groups.reduce((n:number,x:any)=>n+Number(x.unclassifiedLineCount??0),0);
 const catalogueTotals=hsnSacCatalogueValidation.totals;
 const unmappedOutwardHsnCodes=Number(catalogueTotals.unmappedCodeCount??0);
 const missingOutwardUqcMappings=Number(catalogueTotals.uqcNotConfiguredCount??0);
 const mismatchedOutwardUqc=Number(catalogueTotals.uqcMismatchCount??0);
 const purchaseCatalogueTotals=purchaseHsnSacCatalogueValidation.totals;
 const approvedItcUtilizationPreviews=itcUtilizationPreviewRequests.filter((x:any)=>String(x.from).slice(0,10)===input.from&&String(x.to).slice(0,10)===input.to);
 const selectedReturnPeriod=input.to.slice(0,7);
 const approvedOpeningBalances=openingBalanceEvidence.filter((x:any)=>x.returnPeriod===selectedReturnPeriod);
 const hasCashLedgerEvidence=approvedOpeningBalances.some((x:any)=>x.balanceType==="electronic_cash_ledger");
 const hasOpeningLiabilityEvidence=approvedOpeningBalances.some((x:any)=>x.balanceType==="opening_tax_liability");
 const approvedItcPreviewRecord=approvedItcUtilizationPreviews[0]??null;
 const itcPreviewSnapshot=approvedItcPreviewRecord?.snapshot??null;
 const openingCashLedger=approvedOpeningBalances.find((x:any)=>x.balanceType==="electronic_cash_ledger")??null;
 const openingTaxLiability=approvedOpeningBalances.find((x:any)=>x.balanceType==="opening_tax_liability")??null;
 const cashHeads=["igst","cgst","sgst","cess"] as const;
 let cashReconciliation:any=null;
 if(itcPreviewSnapshot&&openingCashLedger){
  const components=Object.fromEntries(cashHeads.map(h=>{
   const due=BigInt(itcPreviewSnapshot.remainingLiabilityAfterSetoff?.[h]??"0")+BigInt(itcPreviewSnapshot.rcmCashOnlyLiability?.components?.[h]??"0");
   const available=BigInt(openingCashLedger[h+"Minor"]??"0");
   return [h,{preliminaryCashDueMinor:due.toString(),openingCashLedgerMinor:available.toString(),shortfallMinor:(due>available?due-available:0n).toString(),excessMinor:(available>due?available-due:0n).toString()}];
  }));
  const totals=cashHeads.reduce((a,h)=>({due:a.due+BigInt(components[h].preliminaryCashDueMinor),available:a.available+BigInt(components[h].openingCashLedgerMinor),shortfall:a.shortfall+BigInt(components[h].shortfallMinor)}),{due:0n,available:0n,shortfall:0n});
  cashReconciliation={components,preliminaryCashDueMinor:totals.due.toString(),openingCashLedgerMinor:totals.available.toString(),shortfallMinor:totals.shortfall.toString(),classification:"preliminary_internal_cash_coverage_only_not_gstn_or_statutory_confirmation"};
 }
 const sourceToReturnReconciliation={returnPeriod:selectedReturnPeriod,classification:"source_to_return_evidence_reconciliation_only_not_statutory_validation",
  itcUtilizationPreview:approvedItcPreviewRecord?{id:approvedItcPreviewRecord.id,snapshotSha256:approvedItcPreviewRecord.snapshotSha256,reviewedBy:approvedItcPreviewRecord.reviewedBy}:null,
  openingCashLedger:openingCashLedger?{id:openingCashLedger.id,asOfDate:openingCashLedger.asOfDate,sourceReference:openingCashLedger.sourceReference,evidenceReference:openingCashLedger.evidenceReference}:null,
  openingTaxLiability:openingTaxLiability?{id:openingTaxLiability.id,asOfDate:openingTaxLiability.asOfDate,sourceReference:openingTaxLiability.sourceReference,evidenceReference:openingTaxLiability.evidenceReference,components:{igstMinor:openingTaxLiability.igstMinor,cgstMinor:openingTaxLiability.cgstMinor,sgstMinor:openingTaxLiability.sgstMinor,cessMinor:openingTaxLiability.cessMinor,interestMinor:openingTaxLiability.interestMinor,lateFeeMinor:openingTaxLiability.lateFeeMinor}}:null,
  cashReconciliation};
 const unmappedPurchaseHsnCodes=Number(purchaseCatalogueTotals.unmappedCodeCount??0);
 const missingPurchaseUqc=Number(purchaseCatalogueTotals.invoiceUqcMissingCount??0)+Number(purchaseCatalogueTotals.catalogueUqcMissingCount??0);
 const mismatchedPurchaseUqc=Number(purchaseCatalogueTotals.uqcMismatchCount??0);
 const pendingItcReviewLines=itcItems.filter((x:any)=>!x.decision).length;
 const pendingRcmReviewLines=rcmItems.filter((x:any)=>!x.decision).length;
 const applicableRcmWithoutAssessment=rcmItems.filter((x:any)=>x.decision==="applicable"&&!x.assessmentId).length;
 const rcmAssessmentWithoutJournal=rcmItems.filter((x:any)=>Boolean(x.assessmentId)&&!x.journalEntryId).length;
 const pendingOutputAdjustments=returnAdjustments.filter((x:any)=>x.status==="pending"&&x.taxSide==="output").length;
 const pendingInputAdjustments=returnAdjustments.filter((x:any)=>x.status==="pending"&&x.taxSide==="input").length;
 const pendingGstAdjustments=pendingOutputAdjustments+pendingInputAdjustments;
 const approvedReturnAdjustments=returnAdjustments.filter((x:any)=>x.status==="approved");
 const sumAdjustment=(items:any[],field:"taxableMinor"|"taxMinor")=>items.reduce((n:bigint,x:any)=>n+BigInt(x[field]??"0"),0n).toString();
 const outputAdjustments=approvedReturnAdjustments.filter((x:any)=>x.taxSide==="output");
 const inputAdjustments=approvedReturnAdjustments.filter((x:any)=>x.taxSide==="input");
 const invalidPriorPeriodCorrections=returnAdjustments.filter((x:any)=>x.adjustmentType==="prior_period_correction"&&(!x.originalReturnPeriod||x.originalReturnPeriod>=x.returnPeriod));
 const adjustmentReconciliation={totalCount:returnAdjustments.length,approvedCount:approvedReturnAdjustments.length,pendingCount:returnAdjustments.filter((x:any)=>x.status==="pending").length,rejectedCount:returnAdjustments.filter((x:any)=>x.status==="rejected").length,
  output:{count:outputAdjustments.length,taxableMinor:sumAdjustment(outputAdjustments,"taxableMinor"),taxMinor:sumAdjustment(outputAdjustments,"taxMinor"),increaseCount:outputAdjustments.filter((x:any)=>x.direction==="increase").length,decreaseCount:outputAdjustments.filter((x:any)=>x.direction==="decrease").length},
  input:{count:inputAdjustments.length,taxableMinor:sumAdjustment(inputAdjustments,"taxableMinor"),taxMinor:sumAdjustment(inputAdjustments,"taxMinor"),increaseCount:inputAdjustments.filter((x:any)=>x.direction==="increase").length,decreaseCount:inputAdjustments.filter((x:any)=>x.direction==="decrease").length},
  priorPeriodCorrections:{count:returnAdjustments.filter((x:any)=>x.adjustmentType==="prior_period_correction").length,invalidOriginalPeriodCount:invalidPriorPeriodCorrections.length}};
 const unmatchedApprovedRcmPayments=rcmPaymentItems.filter((x:any)=>x.status==="approved"&&!x.bankReconciled).length;
 const bankMatchedAggregateRcmPayments=rcmPaymentItems.filter((x:any)=>x.status==="approved"&&x.bankReconciled&&(x.allocations??[]).every((a:any)=>!a.assessmentId)).length;
 const bankMatchedLinkedRcmPayments=rcmPaymentItems.filter((x:any)=>x.status==="approved"&&x.bankReconciled&&(x.allocations??[]).some((a:any)=>Boolean(a.assessmentId))).length;
 const gstr1Blockers:string[]=[];
 if(unclassifiedOutwardHsnLines)gstr1Blockers.push("OUTWARD_HSN_SAC_CLASSIFICATION_INCOMPLETE");
 if(pendingOutputAdjustments)gstr1Blockers.push("PENDING_OUTPUT_GST_RETURN_ADJUSTMENTS");
 if(invalidPriorPeriodCorrections.some((x:any)=>x.taxSide==="output"))gstr1Blockers.push("OUTPUT_PRIOR_PERIOD_CORRECTION_REFERENCE_INVALID");
 if(unmappedOutwardHsnCodes)gstr1Blockers.push("OUTWARD_HSN_SAC_NOT_IN_APPROVED_TENANT_CATALOGUE");
 if(missingOutwardUqcMappings)gstr1Blockers.push("OUTWARD_GST_UQC_MAPPING_MISSING");
 if(mismatchedOutwardUqc)gstr1Blockers.push("OUTWARD_GST_UQC_MISMATCH");
 const gstr3bBlockers:string[]=[];
 if(inputTaxExceptions.exceptionCount)gstr3bBlockers.push("INPUT_TAX_COMPONENT_EXCEPTIONS");
 if(pendingItcReviewLines)gstr3bBlockers.push("PENDING_ITC_REVIEW_LINES");
 if(pendingItcReversals.length)gstr3bBlockers.push("PENDING_ITC_REVERSAL_REQUESTS");
 if(approvedUnpostedItcReversals.length)gstr3bBlockers.push("APPROVED_ITC_REVERSALS_WITHOUT_JOURNAL");
 if(pendingInputAdjustments)gstr3bBlockers.push("PENDING_INPUT_GST_RETURN_ADJUSTMENTS");
 if(invalidPriorPeriodCorrections.some((x:any)=>x.taxSide==="input"))gstr3bBlockers.push("INPUT_PRIOR_PERIOD_CORRECTION_REFERENCE_INVALID");
 if(pendingRcmReviewLines)gstr3bBlockers.push("PENDING_RCM_REVIEW_LINES");
 if(applicableRcmWithoutAssessment)gstr3bBlockers.push("APPLICABLE_RCM_LINES_WITHOUT_ASSESSMENT");
 if(rcmAssessmentWithoutJournal)gstr3bBlockers.push("RCM_ASSESSMENTS_WITHOUT_JOURNAL");
 const blockers=[...gstr1Blockers.map(code=>({returnType:"GSTR-1",code})),...gstr3bBlockers.map(code=>({returnType:"GSTR-3B",code}))];
 const warnings:string[]=["GSTN_GSP_SUBMISSION_ADAPTER_NOT_CONFIGURED","GSTN_CHALLAN_VERIFICATION_NOT_AVAILABLE","HSN_SAC_CODE_VALIDITY_NOT_VERIFIED","HSN_SAC_CATALOGUE_IS_TENANT_MAINTAINED_NOT_OFFICIAL_VALIDATION"];
 if(!approvedItcUtilizationPreviews.length)warnings.push("GSTR3B_ITC_UTILIZATION_PREVIEW_NOT_PERSISTED");
 if(!hasCashLedgerEvidence)warnings.push("GSTR3B_OPENING_ELECTRONIC_CASH_LEDGER_EVIDENCE_MISSING");
 if(!hasOpeningLiabilityEvidence)warnings.push("GSTR3B_OPENING_TAX_LIABILITY_EVIDENCE_MISSING");
 if(cashReconciliation&&BigInt(cashReconciliation.shortfallMinor)>0n)warnings.push("GSTR3B_OPENING_CASH_LEDGER_BELOW_PRELIMINARY_REQUIREMENT");
 if(unmatchedApprovedRcmPayments)warnings.push("APPROVED_RCM_PAYMENTS_AWAITING_BANK_MATCH");
 if(bankMatchedAggregateRcmPayments)warnings.push("AGGREGATE_RCM_PAYMENTS_NOT_LINKED_TO_INVOICE_ASSESSMENTS");
 if(Number(purchaseCatalogueTotals.missingCodeCount??0)||unmappedPurchaseHsnCodes||missingPurchaseUqc||mismatchedPurchaseUqc)warnings.push("SUPPLIER_PURCHASE_HSN_SAC_UQC_CATALOGUE_REVIEW_REQUIRED");
 const readiness={classification:"source_evidence_readiness_only_not_statutory_validation",
  overallStatus:blockers.length?"blocked_for_tax_advisor_review":"ready_for_manual_tax_advisor_review",
  gstr1:{status:gstr1Blockers.length?"blocked":"ready_for_manual_tax_advisor_review",blockers:gstr1Blockers,unclassifiedOutwardHsnLines,pendingOutputAdjustments,unmappedOutwardHsnCodes,missingOutwardUqcMappings,mismatchedOutwardUqc},
  gstr3b:{status:gstr3bBlockers.length?"blocked":"ready_for_manual_tax_advisor_review",blockers:gstr3bBlockers,
   pendingItcReviewLines,pendingItcReversals:pendingItcReversals.length,approvedUnpostedItcReversals:approvedUnpostedItcReversals.length,
   pendingInputAdjustments,pendingRcmReviewLines,applicableRcmWithoutAssessment,rcmAssessmentWithoutJournal},
  electronicSubmission:{status:"not_configured",ready:false,provider:"none"},
  rcmPaymentEvidence:{bankMatchedLinked:bankMatchedLinkedRcmPayments,bankMatchedAggregateOnly:bankMatchedAggregateRcmPayments,approvedAwaitingBankMatch:unmatchedApprovedRcmPayments},purchaseClassification:{missingCodeCount:Number(purchaseCatalogueTotals.missingCodeCount??0),unmappedCodeCount:unmappedPurchaseHsnCodes,missingUqcCount:missingPurchaseUqc,uqcMismatchCount:mismatchedPurchaseUqc},adjustmentReconciliation,approvedItcUtilizationPreviewCount:approvedItcUtilizationPreviews.length,openingCashLedgerEvidencePresent:hasCashLedgerEvidence,openingTaxLiabilityEvidencePresent:hasOpeningLiabilityEvidence,preliminaryCashShortfallMinor:cashReconciliation?.shortfallMinor??null,
  blockerCount:blockers.length,warningCount:warnings.length,blockers,warnings};
 const rowCounts={outwardHsnRateGroups:outwardHsnRateSummary.groups.length,purchaseHsnGroups:purchaseHsnSummary.groups.length,
  inputTaxComponentExceptions:inputTaxExceptions.exceptionCount,rcmInvoiceLines:rcmItems.length,
  rcmAssessedLines:rcmItems.filter((x:any)=>Boolean(x.assessmentId)).length,rcmJournalPostedLines:rcmItems.filter((x:any)=>Boolean(x.journalEntryId)).length,itcReviewLines:itcItems.length,itcReviewedLines:itcItems.filter((x:any)=>Boolean(x.decision)).length,itcReversalRequests:itcReversalItems.length,approvedItcReversals:itcReversalItems.filter((x:any)=>x.status==="approved").length,postedItcReversals:postedItcReversals.length,approvedUnpostedItcReversals:approvedUnpostedItcReversals.length,pendingItcReversals:pendingItcReversals.length,gstReturnAdjustments:returnAdjustments.length,invalidPriorPeriodCorrections:invalidPriorPeriodCorrections.length,approvedGstReturnAdjustments:returnAdjustments.filter((x:any)=>x.status==="approved").length,rcmPaymentRequests:rcmPaymentItems.length,approvedRcmPayments:rcmPaymentItems.filter((x:any)=>x.status==="approved").length,bankMatchedRcmPayments:rcmPaymentItems.filter((x:any)=>x.bankReconciled).length,assessmentLinkedRcmPayments:rcmPaymentItems.filter((x:any)=>x.bankReconciled&&(x.allocations??[]).some((a:any)=>Boolean(a.assessmentId))).length,gstr1ReadinessBlockers:gstr1Blockers.length,unmappedOutwardHsnCodes,missingOutwardUqcMappings,mismatchedOutwardUqc,unmappedPurchaseHsnCodes,missingPurchaseUqc,mismatchedPurchaseUqc,gstr3bReadinessBlockers:gstr3bBlockers.length,readinessWarnings:warnings.length,approvedItcUtilizationPreviews:approvedItcUtilizationPreviews.length,approvedOpeningBalanceEvidence:approvedOpeningBalances.length,sourceToReturnReconciliation:cashReconciliation?1:0};
 const pack={schemaVersion:"1.0",generatedAt:new Date().toISOString(),period:{from:input.from,to:input.to},
  purpose:"finance_and_tax_advisor_review_preparation_only",
  limitations:["Not a statutory GSTR-1 or GSTR-3B return","Not GSTN-validated and not submitted","HSN/SAC presence does not certify code validity or statutory UQC classification","Tenant-maintained HSN/SAC/UQC catalogue matches are not official GSTN/CBIC code certification","Input tax and ITC treatment require independent statutory review","RCM assessment and payment evidence are internal records; challan/CIN has not been verified with GSTN","Readiness blockers and warnings are source-completeness checks, not statutory GSTN validation or a filing guarantee"],
  gstSummary,outwardHsnRateSummary,purchaseHsnSummary,inputTaxExceptions,outwardHsnCoverage,hsnSacCatalogueValidation,purchaseHsnSacCatalogueValidation,approvedItcUtilizationPreviews,openingBalanceEvidence:approvedOpeningBalances,sourceToReturnReconciliation,rcmInvoiceLines:rcmItems,itcReviewLines:itcItems,itcReversalRequests:itcReversalItems,itcReversalAccounting,gstReturnAdjustments:returnAdjustments,adjustmentReconciliation,rcmPaymentRequests:rcmPaymentItems,readiness,rowCounts};
 const content=JSON.stringify(pack,null,2)+"\n",sha256=createHash("sha256").update(content,"utf8").digest("hex");
 const fileName="gst-return-preparation-"+input.from+"-to-"+input.to+".json";
 const audit=await withTenantTransaction(tenantId,async tx=>{
  const rows=await sequelize.query<any>(`INSERT INTO finance.gst_return_preparation_exports(tenant_id,from_date,to_date,requested_by,file_name,row_counts,content_sha256)
   VALUES(:tenantId,:fromDate,:toDate,:userId,:fileName,CAST(:counts AS jsonb),:sha256) RETURNING id`,
   {replacements:{tenantId,fromDate:input.from,toDate:input.to,userId,fileName,counts:JSON.stringify(rowCounts),sha256},type:QueryTypes.SELECT,transaction:tx});
  return rows[0].id;
 });
 return {exportId:audit,fileName,rowCount:Object.values(rowCounts).reduce((a,b)=>a+b,0),sha256,content};
}

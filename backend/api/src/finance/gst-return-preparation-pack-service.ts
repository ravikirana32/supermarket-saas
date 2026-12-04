import {createHash} from "node:crypto";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {withTenantTransaction} from "../tenancy/context.js";
import {getGstSummary,getGstRateSummary,getGstPurchaseHsnSummary,getGstInputTaxExceptions,getGstHsnClassificationCoverage} from "./service.js";
import {listSupplierInvoiceRcmReviewQueue} from "./supplier-invoice-rcm-review-service.js";
import {listSupplierInvoiceItcReviewQueue} from "./supplier-invoice-itc-review-service.js";
import {listSupplierInvoiceItcReversalRequests} from "./supplier-invoice-itc-reversal-service.js";
import {listGstReturnAdjustments} from "./gst-return-adjustment-service.js";
const fail=(code:string,statusCode=400)=>Object.assign(new Error(code),{statusCode});
export async function exportGstReturnPreparationPack(tenantId:string,userId:string,input:{from:string;to:string}){
 if(input.to<input.from)throw fail("INVALID_DATE_RANGE",400);
 const from=new Date(input.from+"T00:00:00Z").getTime(),to=new Date(input.to+"T00:00:00Z").getTime();
 if(!Number.isFinite(from)||!Number.isFinite(to)||to-from>366*86400000)throw fail("GST_RETURN_PREPARATION_MAX_RANGE_366_DAYS",400);
 const [gstSummary,outwardHsnRateSummary,purchaseHsnSummary,inputTaxExceptions,outwardHsnCoverage,rcmQueue,itcQueue,itcReversals,returnAdjustments,rcmPaymentRequests]=await Promise.all([
  getGstSummary(tenantId,{from:input.from,to:input.to}),
  getGstRateSummary(tenantId,{from:input.from,to:input.to}),
  getGstPurchaseHsnSummary(tenantId,{from:input.from,to:input.to}),
  getGstInputTaxExceptions(tenantId,{from:input.from,to:input.to}),
  getGstHsnClassificationCoverage(tenantId,{from:input.from,to:input.to}),
  listSupplierInvoiceRcmReviewQueue(tenantId),
  listSupplierInvoiceItcReviewQueue(tenantId),
  listSupplierInvoiceItcReversalRequests(tenantId),
  listGstReturnAdjustments(tenantId,{from:input.from,to:input.to}),
  listSupplierInvoiceRcmPaymentRequests(tenantId)
 ]);
 const rcmItems=rcmQueue.filter((x:any)=>String(x.invoiceDate).slice(0,10)>=input.from&&String(x.invoiceDate).slice(0,10)<=input.to);
 const itcItems=itcQueue.filter((x:any)=>String(x.invoiceDate).slice(0,10)>=input.from&&String(x.invoiceDate).slice(0,10)<=input.to);
 const itcReversalItems=itcReversals.filter((x:any)=>{const d=String(x.postingId?x.postingDate:x.invoiceDate).slice(0,10);return d>=input.from&&d<=input.to;});
 const postedItcReversals=itcReversalItems.filter((x:any)=>Boolean(x.postingId));
 const approvedUnpostedItcReversals=itcReversalItems.filter((x:any)=>x.status==="approved"&&!x.postingId);
 const pendingItcReversals=itcReversalItems.filter((x:any)=>x.status==="pending");
 const itcReversalAccounting={postedCount:postedItcReversals.length,approvedUnpostedCount:approvedUnpostedItcReversals.length,pendingCount:pendingItcReversals.length,
  postedFunctionalMinor:postedItcReversals.reduce((v:bigint,x:any)=>v+BigInt(x.amountFunctionalMinor??"0"),0n).toString(),
  functionalCurrencyCode:postedItcReversals[0]?.functionalCurrencyCode??null,
  postedJournals:postedItcReversals.map((x:any)=>({requestId:x.id,invoiceNumber:x.invoiceNumber,reasonCode:x.reasonCode,journalNumber:x.journalNumber,postingDate:x.postingDate,amountFunctionalMinor:x.amountFunctionalMinor,functionalCurrencyCode:x.functionalCurrencyCode,offsetAccountCode:x.offsetAccountCode}))};
 const rowCounts={outwardHsnRateGroups:outwardHsnRateSummary.groups.length,purchaseHsnGroups:purchaseHsnSummary.groups.length,
  inputTaxComponentExceptions:inputTaxExceptions.exceptionCount,rcmInvoiceLines:rcmItems.length,
  rcmAssessedLines:rcmItems.filter((x:any)=>Boolean(x.assessmentId)).length,rcmJournalPostedLines:rcmItems.filter((x:any)=>Boolean(x.journalEntryId)).length,itcReviewLines:itcItems.length,itcReviewedLines:itcItems.filter((x:any)=>Boolean(x.decision)).length,itcReversalRequests:itcReversalItems.length,approvedItcReversals:itcReversalItems.filter((x:any)=>x.status==="approved").length,postedItcReversals:postedItcReversals.length,approvedUnpostedItcReversals:approvedUnpostedItcReversals.length,pendingItcReversals:pendingItcReversals.length,gstReturnAdjustments:returnAdjustments.length,approvedGstReturnAdjustments:returnAdjustments.filter((x:any)=>x.status==="approved").length,rcmPaymentRequests:rcmPaymentRequests.length,approvedRcmPayments:rcmPaymentRequests.filter((x:any)=>x.status==="approved").length,bankMatchedRcmPayments:rcmPaymentRequests.filter((x:any)=>x.bankReconciled).length,assessmentLinkedRcmPayments:rcmPaymentRequests.filter((x:any)=>x.bankReconciled&&(x.allocations??[]).some((a:any)=>Boolean(a.assessmentId))).length};
 const pack={schemaVersion:"1.0",generatedAt:new Date().toISOString(),period:{from:input.from,to:input.to},
  purpose:"finance_and_tax_advisor_review_preparation_only",
  limitations:["Not a statutory GSTR-1 or GSTR-3B return","Not GSTN-validated and not submitted","HSN/SAC presence does not certify code validity or statutory UQC classification","Input tax and ITC treatment require independent statutory review","RCM assessment and payment evidence are internal records; challan/CIN has not been verified with GSTN"],
  gstSummary,outwardHsnRateSummary,purchaseHsnSummary,inputTaxExceptions,outwardHsnCoverage,rcmInvoiceLines:rcmItems,itcReviewLines:itcItems,itcReversalRequests:itcReversalItems,itcReversalAccounting,gstReturnAdjustments:returnAdjustments,rcmPaymentRequests,rowCounts};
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

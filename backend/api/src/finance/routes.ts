import {getFinancePostingOutboxSummary,reconcileFinancePostingSources,retryFinancePostingOutboxItem,postExchangeReplacementSaleJournal,postExchangeInspectionReturnAccounting,postExchangeAccountingBundle,listExchangeAccountingOrchestrations,listExchangeLifecycleReconciliation,processExchangeAccountingBacklog,retryDeadLetteredExchangeAccounting,reconcileExchangeSettlementPaymentForFinance,dispatchOrReconcileExchangeSettlementRefundForFinance,reopenExchangeSettlementRefundAfterReviewForFinance,listExchangeSettlementRefundReopenRequestsForFinance,listExchangeSettlementRefundReopenHistoryForFinance,reviewExchangeSettlementRefundReopenRequestForFinance} from "./service.js";
import {createFinanceExchangeRate,listFinanceExchangeRates,previewFinanceFxConversion,importFinanceBankStatement,listFinanceBankStatements,listFinanceBankStatementLines,getFinanceBankReconciliationAgeing,autoMatchFinanceBankStatement,manuallyMatchFinanceBankStatementLine} from "./bank-reconciliation-service.js";
import {seedOpeningStockCosts,createLandedCost,listCostAdjustments,matchSupplierInvoiceLineToPurchaseOrder,listSupplierInvoiceCostVariances,applySupplierInvoiceCostVariance,matchSupplierInvoiceLineToGrn,listSupplierInvoiceGrnMatches,listSupplierInvoiceMatchExceptions,resolveSupplierInvoiceMatchException,listMovingAverageCosts} from "./inventory-costing-service.js";
import {createJournalReversalRequest,reviewJournalReversalRequest,listJournalReversalRequests} from "./journal-reversal-service.js";
import {Router} from "express";
import {chargebackFinanceRouter} from "./chargeback-routes.js";
import {issueSupplierCreditNote,listSupplierCreditNotes} from "./supplier-credit-note-service.js";
import {createSupplierPaymentApprovalRequest,reviewSupplierPaymentApprovalRequest,listSupplierPaymentApprovalRequests} from "./supplier-payment-approval-service.js";
import {createSupplierTdsCertificate,verifySupplierTdsCertificate,revokeSupplierTdsCertificate,listSupplierTdsCertificates,listSupplierTdsCertificateDocuments,reviewSupplierTdsCertificateDocument,getSupplierTdsCertificateDocument} from "./supplier-tds-certificate-service.js";
import {createSupplierTdsRule,listSupplierTdsRules,previewSupplierTds} from "./supplier-tds-governance-service.js";
import {exportSupplierTdsRegister,getSupplierTdsFilingReadiness} from "./supplier-tds-register-service.js";
import {previewGstHsnBackfill,createGstHsnBackfillRequest,reviewGstHsnBackfillRequest,listGstHsnBackfillRequests} from "./gst-hsn-backfill-service.js";
import {listSupplierInvoiceRcmReviewQueue,reviewSupplierInvoiceRcmLine,createSupplierInvoiceRcmAssessment} from "./supplier-invoice-rcm-review-service.js";
import {listSupplierInvoiceItcReviewQueue,reviewSupplierInvoiceItcLine} from "./supplier-invoice-itc-review-service.js";
import {createSupplierInvoiceItcReversalRequest,reviewSupplierInvoiceItcReversalRequest,listSupplierInvoiceItcReversalRequests,postSupplierInvoiceItcReversalJournal} from "./supplier-invoice-itc-reversal-service.js";
import {createGstReturnAdjustment,listGstReturnAdjustments,reviewGstReturnAdjustment} from "./gst-return-adjustment-service.js";
import {createGstHsnSacCatalogueEntry,listGstHsnSacCatalogue,reviewGstHsnSacCatalogueEntry,getGstHsnSacCatalogueValidation,getGstPurchaseHsnSacCatalogueValidation} from "./gst-hsn-sac-catalogue-service.js";
import {previewGstItcUtilization,createGstItcUtilizationPreviewRequest,listGstItcUtilizationPreviewRequests,reviewGstItcUtilizationPreviewRequest} from "./gst-itc-utilization-service.js";
import {createGstReturnOpeningBalanceEvidence,listGstReturnOpeningBalanceEvidence,reviewGstReturnOpeningBalanceEvidence} from "./gst-return-opening-balance-service.js";
import {getGstReturnPeriodReadiness,createGstReturnPeriodReview,listGstReturnPeriodReviews,reviewGstReturnPeriodReview} from "./gst-return-period-review-service.js";
import {createSupplierInvoiceRcmPaymentRequest,reviewSupplierInvoiceRcmPaymentRequest,listSupplierInvoiceRcmPaymentRequests} from "./supplier-invoice-rcm-payment-service.js";
import {exportGstReturnPreparationPack} from "./gst-return-preparation-pack-service.js";
import {createGstGspConnector,listGstGspConnectors,reviewGstGspConnector,disableGstGspConnector,createGstReturnSubmission,listGstReturnSubmissions,reviewGstReturnSubmission,createGstReturnSubmissionReceipt,listGstReturnSubmissionReceipts,reviewGstReturnSubmissionReceipt} from "./gst-gsp-governance-service.js";
import {createSupplierTdsPaymentRequest,reviewSupplierTdsPaymentRequest,listSupplierTdsPaymentRequests,listOutstandingSupplierTdsLiabilityAccounts} from "./supplier-tds-payment-service.js";
import {getGstComponentReconciliation} from "./gst-component-reconciliation-service.js";
import {exportSupplierTdsCompliancePack} from "./supplier-tds-compliance-pack-service.js";
import {createSupplierDebitNoteClaim,listSupplierDebitNoteClaims,respondToSupplierDebitNoteClaim,settleSupplierDebitNoteClaim} from "./supplier-debit-note-claim-service.js";
import {z} from "zod";
import {createAccountingExport,listAccountingExportRuns} from "./accounting-export-service.js";
import {requireAuth,requireRecentMfa} from "../auth/middleware.js";
import {resolveTenantContext} from "../tenancy/context.js";
import {requireTenantPermission} from "../tenancy/authorization.js";
import {
 initializeFinance,getFinanceSettings,listAccounts,createAccount,createFiscalPeriod,listFiscalPeriods,closeFiscalPeriod,requestFiscalPeriodReopen,listFiscalPeriodReopenRequests,reviewFiscalPeriodReopenRequest,
 createManualJournal,updateDraftJournal,postJournal,postSalesSource,trialBalance,financialStatement,payMarketplaceCommission,
 createSupplierInvoice,paySupplierInvoice,listSupplierInvoices,reviewSupplierInvoice,createSettlement,listSettlements,reconcileSettlement,
 postInventoryValuation,postInventoryValuationFromBatchCosts,getFinanceJournal,listJournalEntries,createCommissionPolicy,accrueMarketplaceCommission,getGstSummary,getGstRateSummary,getGstInputTaxExceptions,getGstHsnClassificationCoverage,getGstPurchaseHsnSummary,postSupplierInvoiceRcmAssessmentJournal,listMarketplaceCommissions
} from "./service.js";

export const financeRouter=Router();
financeRouter.use(requireAuth,resolveTenantContext);

financeRouter.get("/finance/bank-reconciliation/ageing",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{
  const p=z.object({limit:z.coerce.number().int().min(1).max(500).default(100),bucket:z.enum(["all","0_2","3_7","8_30","over_30"]).default("all")}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await getFinanceBankReconciliationAgeing(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/bank-statements",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await listFinanceBankStatements(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/bank-statements",requireTenantPermission("finance.bank.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({accountCode:z.string().min(2).max(24),statementReference:z.string().trim().min(2).max(180),
  fromDate:z.string().date(),toDate:z.string().date(),currencyCode:z.string().regex(/^[A-Z]{3}$/),openingBalanceMinor:z.string().regex(/^\d{1,16}$/),
  closingBalanceMinor:z.string().regex(/^\d{1,16}$/),lines:z.array(z.object({lineReference:z.string().trim().min(1).max(180),
   transactionDate:z.string().date(),description:z.string().max(500),direction:z.enum(["credit","debit"]),amountMinor:z.string().regex(/^\d{1,16}$/),
   externalReference:z.string().max(180).nullable().optional()}).strict()).min(1).max(10000)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await importFinanceBankStatement(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/bank-statements/:statementId/lines",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await listFinanceBankStatementLines(req.tenant!.tenantId,req.params.statementId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/bank-statements/:statementId/auto-match",requireTenantPermission("finance.bank.manage"),requireRecentMfa,async(req,res,next)=>{
 try{return res.json({data:await autoMatchFinanceBankStatement(req.tenant!.tenantId,req.auth!.userId,req.params.statementId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/bank-statement-lines/:lineId/match",requireTenantPermission("finance.bank.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({sourceType:z.enum(["settlement_batch","supplier_payment","supplier_invoice_rcm_payment","supplier_tds_payment"]),sourceId:z.string().uuid()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await manuallyMatchFinanceBankStatementLine(req.tenant!.tenantId,req.auth!.userId,req.params.lineId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/exchange-rates",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await listFinanceExchangeRates(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/exchange-rates",requireTenantPermission("finance.fx.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({baseCurrencyCode:z.string().regex(/^[A-Z]{3}$/),quoteCurrencyCode:z.string().regex(/^[A-Z]{3}$/),
  effectiveOn:z.string().date(),rate:z.string().regex(/^\d{1,12}(\.\d{1,12})?$/),source:z.string().trim().min(2).max(80),
  sourceReference:z.string().max(240).nullable().optional()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createFinanceExchangeRate(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/fx-conversion",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({amountMinor:z.string().regex(/^\d{1,14}$/),baseCurrencyCode:z.string().regex(/^[A-Z]{3}$/),date:z.string().date()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await previewFinanceFxConversion(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});

financeRouter.post("/finance/opening-costs",requireTenantPermission("finance.valuation.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({documentReference:z.string().trim().min(2).max(120),asOfDate:z.string().date(),currencyCode:z.string().regex(/^[A-Z]{3}$/),
  lines:z.array(z.object({layerType:z.enum(["stock","batch"]),warehouseId:z.string().uuid(),locationId:z.string().uuid(),variantId:z.string().uuid(),
   batchId:z.string().uuid().nullable().optional(),quantity:z.string().regex(/^\\d{1,12}(\\.\\d{1,3})?$/),unitCostMinor:z.string().regex(/^\\d{1,14}$/)}).strict()).min(1).max(5000)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await seedOpeningStockCosts(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/landed-costs",requireTenantPermission("finance.valuation.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({documentReference:z.string().trim().min(2).max(120),sourceSupplierInvoiceId:z.string().uuid().nullable().optional(),
  currencyCode:z.string().regex(/^[A-Z]{3}$/),effectiveDate:z.string().date(),totalMinor:z.string().regex(/^\\d{1,14}$/),
  allocations:z.array(z.object({layerType:z.enum(["stock","batch"]),costLayerId:z.string().uuid(),amountMinor:z.string().regex(/^\\d{1,14}$/)}).strict()).min(1).max(5000)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createLandedCost(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/landed-costs",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await listCostAdjustments(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-invoice-match-exceptions",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierInvoiceMatchExceptions(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoice-match-exceptions/:exceptionId/resolve",requireTenantPermission("finance.supplier.variance.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.exceptionId),p=z.object({decision:z.enum(["accepted","rejected","credit_note_required","disputed"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.json({data:await resolveSupplierInvoiceMatchException(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});}catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-invoice-cost-variances",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierInvoiceCostVariances(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoice-lines/:lineId/purchase-order-match",requireTenantPermission("finance.supplier.variance.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({invoiceId:z.string().uuid(),purchaseOrderLineId:z.string().uuid(),quantity:z.string().regex(/^\\d{1,12}(\\.\\d{1,3})?$/),invoiceUnitPriceMinor:z.string().regex(/^\\d{1,14}$/)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await matchSupplierInvoiceLineToPurchaseOrder(req.tenant!.tenantId,req.auth!.userId,{...p.data,invoiceLineId:req.params.lineId})});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoice-lines/:lineId/grn-match",requireTenantPermission("finance.supplier.variance.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({invoiceId:z.string().uuid(),receiptLineId:z.string().uuid(),quantity:z.string().regex(/^\\d{1,12}(\\.\\d{1,3})?$/),invoiceUnitPriceMinor:z.string().regex(/^\\d{1,14}$/),idempotencyKey:z.string().min(12).max(120)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await matchSupplierInvoiceLineToGrn(req.tenant!.tenantId,req.auth!.userId,{...p.data,invoiceLineId:req.params.lineId})});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-invoice-lines/:lineId/grn-matches",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierInvoiceGrnMatches(req.tenant!.tenantId,req.params.lineId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoice-lines/:lineId/apply-cost-variance",requireTenantPermission("finance.supplier.variance.manage"),requireRecentMfa,async(req,res,next)=>{
 try{return res.json({data:await applySupplierInvoiceCostVariance(req.tenant!.tenantId,req.auth!.userId,req.params.lineId)});}catch(e){return next(e);}
});
financeRouter.get("/finance/posting-outbox",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await getFinancePostingOutboxSummary(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/posting-outbox/reconcile",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{
  const p=z.object({from:z.string().date(),to:z.string().date(),limit:z.number().int().min(1).max(500).default(250)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  if(p.data.to<p.data.from||new Date(p.data.to).getTime()-new Date(p.data.from).getTime()>366*86400000)
   return res.status(400).json({error:"INVALID_RECONCILIATION_RANGE"});
  return res.json({data:await reconcileFinancePostingSources(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/posting-outbox/:outboxId/retry",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.outboxId);
  const p=z.object({reason:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await retryFinancePostingOutboxItem(req.tenant!.tenantId,req.auth!.userId,id.data,p.data.reason)});
 }catch(e){return next(e);}
});
const line=z.object({accountCode:z.string().trim().min(1).max(24),storeId:z.string().uuid().nullable().optional(),
 warehouseId:z.string().uuid().nullable().optional(),description:z.string().max(300).nullable().optional(),debitMinor:z.string().regex(/^\d{1,14}$/),
 creditMinor:z.string().regex(/^\d{1,14}$/)}).strict().superRefine((v,ctx)=>{
 if(v.warehouseId&&!v.storeId)ctx.addIssue({code:z.ZodIssueCode.custom,path:["storeId"],message:"Store is required when warehouse is supplied"});
});
financeRouter.post("/finance/initialize",requireTenantPermission("finance.account.manage"),async(req,res,next)=>{
 try{const p=z.object({currencyCode:z.string().regex(/^[A-Z]{3}$/).default("INR")}).strict().safeParse(req.body??{});
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await initializeFinance(req.tenant!.tenantId,p.data.currencyCode.toUpperCase())});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/settings",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await getFinanceSettings(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.get("/finance/accounts",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await listAccounts(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/accounts",requireTenantPermission("finance.account.manage"),async(req,res,next)=>{
 try{const p=z.object({code:z.string().trim().min(2).max(24).regex(/^[0-9A-Za-z._-]+$/),
  name:z.string().trim().min(2).max(120),accountType:z.enum(["asset","liability","equity","revenue","expense"]),
  normalBalance:z.enum(["debit","credit"]),parentAccountId:z.string().uuid().nullable().optional()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createAccount(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/fiscal-periods",requireTenantPermission("finance.period.manage"),async(req,res,next)=>{
 try{return res.json({data:await listFiscalPeriods(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/fiscal-periods",requireTenantPermission("finance.period.manage"),async(req,res,next)=>{
 try{const p=z.object({name:z.string().trim().min(3).max(80),startsOn:z.string().date(),endsOn:z.string().date()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  if(p.data.endsOn<p.data.startsOn)return res.status(400).json({error:"INVALID_FISCAL_PERIOD_RANGE"});
  return res.status(201).json({data:await createFiscalPeriod(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/fiscal-period-reopen-requests",requireTenantPermission("finance.period.manage"),async(req,res,next)=>{
 try{const p=z.object({periodId:z.string().uuid().optional()}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await listFiscalPeriodReopenRequests(req.tenant!.tenantId,p.data.periodId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/fiscal-periods/:periodId/reopen-requests",requireTenantPermission("finance.period.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.periodId),p=z.object({reason:z.string().trim().min(5).max(500),idempotencyKey:z.string().trim().min(12).max(160)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.status(201).json({data:await requestFiscalPeriodReopen(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});}catch(e){return next(e);}
});
financeRouter.post("/finance/fiscal-period-reopen-requests/:requestId/review",requireTenantPermission("finance.period.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.requestId),p=z.object({decision:z.enum(["approved","rejected"]),reason:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.json({data:await reviewFiscalPeriodReopenRequest(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});}catch(e){return next(e);}
});
financeRouter.post("/finance/fiscal-periods/:periodId/close",requireTenantPermission("finance.period.manage"),requireRecentMfa,async(req,res,next)=>{
 try{return res.json({data:await closeFiscalPeriod(req.tenant!.tenantId,req.auth!.userId,req.params.periodId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/journals",requireTenantPermission("finance.journal.manage"),async(req,res,next)=>{
 try{const p=z.object({entryDate:z.string().date(),description:z.string().trim().min(3).max(500),
  reference:z.string().max(160).nullable().optional(),currencyCode:z.string().regex(/^[A-Z]{3}$/).default("INR"),
  lines:z.array(line).min(2).max(100)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createManualJournal(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.patch("/finance/journals/:journalId",requireTenantPermission("finance.journal.manage"),async(req,res,next)=>{
 try{const p=z.object({entryDate:z.string().date(),description:z.string().trim().min(3).max(500),
  reference:z.string().max(160).nullable().optional(),currencyCode:z.string().regex(/^[A-Z]{3}$/),
  lines:z.array(line).min(2).max(100)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await updateDraftJournal(req.tenant!.tenantId,req.auth!.userId,req.params.journalId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/journals/:journalId/post",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{return res.json({data:await postJournal(req.tenant!.tenantId,req.auth!.userId,req.params.journalId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/journals/:journalId/reverse",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.journalId),p=z.object({entryDate:z.string().date(),
  reasonCode:z.enum(["duplicate_entry","incorrect_amount","incorrect_account","incorrect_period","duplicate_source","other"]),
  reason:z.string().trim().min(5).max(300),idempotencyKey:z.string().trim().min(12).max(120)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.status(202).json({data:await createJournalReversalRequest(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/journal-reversal-requests",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({status:z.enum(["pending","approved","rejected"]).optional(),limit:z.coerce.number().int().min(1).max(200).default(100)}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listJournalReversalRequests(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/journal-reversal-requests/:requestId/review",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.requestId),p=z.object({decision:z.enum(["approve","reject"]),reviewNote:z.string().trim().min(5).max(300)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await reviewJournalReversalRequest(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/journals",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date().optional(),to:z.string().date().optional(),
  status:z.enum(["draft","posted","reversed"]).optional(),limit:z.coerce.number().int().min(1).max(500).default(100)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listJournalEntries(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/journals/:journalId",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await getFinanceJournal(req.tenant!.tenantId,req.params.journalId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/source-postings",requireTenantPermission("finance.journal.manage"),async(req,res,next)=>{
 try{const p=z.object({sourceType:z.enum(["pos_bill","commerce_order"]),sourceId:z.string().uuid()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await postSalesSource(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/reports/overview",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{
  const p=z.object({from:z.string().date().optional(),to:z.string().date().optional()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const to=p.data.to??new Date().toISOString().slice(0,10),from=p.data.from??to.slice(0,8)+"01";
  if(from>to)return res.status(400).json({error:"INVALID_REPORT_DATE_RANGE"});
  const tenantId=req.tenant!.tenantId,settings=await getFinanceSettings(tenantId);
  if(!settings)return res.json({data:{initialized:false,period:{from,to},metrics:[],nextActions:[]}});
  const [invoices,settlements,journals,gstSummary,trial,financial,bankStatements,movingAverage,paymentApprovals,outbox]=await Promise.all([
   listSupplierInvoices(tenantId,{limit:200}),listSettlements(tenantId,{limit:200}),listJournalEntries(tenantId,{from,to,limit:200}),
   getGstSummary(tenantId,{from,to}),trialBalance(tenantId,{from,to}),financialStatement(tenantId,{from,to}),
   listFinanceBankStatements(tenantId),listMovingAverageCosts(tenantId,{}),listSupplierPaymentApprovalRequests(tenantId),getFinancePostingOutboxSummary(tenantId)
  ]);
  const openInvoices=invoices.filter((x:any)=>BigInt(String(x.outstandingMinor??"0"))>0n&&!["draft","rejected","cancelled"].includes(String(x.status)));
  const overdueInvoices=openInvoices.filter((x:any)=>x.dueDate&&String(x.dueDate)<to);
  const pendingPaymentApprovals=paymentApprovals.filter((x:any)=>x.status==="pending");
  const openSettlements=settlements.filter((x:any)=>!["posted","reconciled","closed","cancelled"].includes(String(x.status)));
  const draftJournals=journals.filter((x:any)=>x.status==="draft");
  const unmatchedBankLines=bankStatements.reduce((sum:number,x:any)=>sum+Number(x.unmatchedCount??0),0);
  const costCoverageExceptions=movingAverage.filter((x:any)=>x.coverageStatus!=="complete");
  const outboxCounts=Object.fromEntries((outbox.counts??[]).map((x:any)=>[x.status,Number(x.count)]));
  const pendingOutbox=Number(outboxCounts.pending??0)+Number(outboxCounts.processing??0),deadLetters=Number(outboxCounts.dead_letter??0);
  const nextActions:any[]=[];
  const add=(key:string,label:string,count:number,priority:"high"|"medium")=>{if(count>0)nextActions.push({key,label,count,priority});};
  add("supplier_payment_approvals","Review supplier payment approvals",pendingPaymentApprovals.length,"high");
  add("overdue_supplier_invoices","Review overdue supplier invoices",overdueInvoices.length,"high");
  add("bank_reconciliation","Match unmatched bank statement lines",unmatchedBankLines,"high");
  add("finance_posting_outbox","Resolve finance posting dead letters",deadLetters,"high");
  add("provider_settlements","Reconcile provider settlement batches",openSettlements.length,"medium");
  add("draft_journals","Review draft journal entries",draftJournals.length,"medium");
  add("inventory_cost_coverage","Resolve inventory cost coverage exceptions",costCoverageExceptions.length,"medium");
  return res.json({data:{initialized:true,period:{from,to},metrics:{
   openSupplierInvoices:openInvoices.length,overdueSupplierInvoices:overdueInvoices.length,pendingSupplierPaymentApprovals:pendingPaymentApprovals.length,
   openSettlements:openSettlements.length,draftJournals:draftJournals.length,unmatchedBankLines,pendingOutbox,deadLetters,
   inventoryCostCoverageExceptions:costCoverageExceptions.length,trialBalanceDebitMinor:trial.reduce((n:any,x:any)=>n+BigInt(x.debitMinor??"0"),0n).toString(),
   trialBalanceCreditMinor:trial.reduce((n:any,x:any)=>n+BigInt(x.creditMinor??"0"),0n).toString()
  },financialSummary:financial,gstSummary,nextActions,details:{
   overdueSupplierInvoices:overdueInvoices.slice(0,10),pendingSupplierPaymentApprovals:pendingPaymentApprovals.slice(0,10),
   openSettlements:openSettlements.slice(0,10),draftJournals:draftJournals.slice(0,10),costCoverageExceptions:costCoverageExceptions.slice(0,10),
   deadLetters:(outbox.deadLetters??[]).slice(0,10),unmatchedBankStatements:bankStatements.filter((x:any)=>Number(x.unmatchedCount??0)>0).slice(0,10)
  }}});
 }catch(e){return next(e);}
});

financeRouter.get("/finance/reports/trial-balance",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date(),storeId:z.string().uuid().optional()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  if(p.data.to<p.data.from)return res.status(400).json({error:"INVALID_DATE_RANGE"});
  return res.json({data:await trialBalance(req.tenant!.tenantId,{...p.data,storeId:p.data.storeId??null})});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/reports/gst-summary",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date(),storeId:z.string().uuid().optional()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  if(p.data.to<p.data.from)return res.status(400).json({error:"INVALID_DATE_RANGE"});
  return res.json({data:await getGstSummary(req.tenant!.tenantId,{...p.data,storeId:p.data.storeId??null})});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/reports/gst-rate-summary",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date(),storeId:z.string().uuid().optional()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  if(p.data.to<p.data.from)return res.status(400).json({error:"INVALID_DATE_RANGE"});
  return res.json({data:await getGstRateSummary(req.tenant!.tenantId,{...p.data,storeId:p.data.storeId??null})});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/reports/gst-input-tax-exceptions",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  if(p.data.to<p.data.from)return res.status(400).json({error:"INVALID_DATE_RANGE"});
  return res.json({data:await getGstInputTaxExceptions(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/reports/gst-hsn-coverage",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date(),storeId:z.string().uuid().optional()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  if(p.data.to<p.data.from)return res.status(400).json({error:"INVALID_DATE_RANGE"});
  return res.json({data:await getGstHsnClassificationCoverage(req.tenant!.tenantId,{...p.data,storeId:p.data.storeId??null})});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/reports/gst-hsn-backfill/preview",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({fromDate:z.string().date(),toDate:z.string().date()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await previewGstHsnBackfill(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/gst-hsn-backfill-requests",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await listGstHsnBackfillRequests(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/gst-hsn-backfill-requests",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({fromDate:z.string().date(),toDate:z.string().date(),reason:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createGstHsnBackfillRequest(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gst-hsn-backfill-requests/:requestId/review",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.requestId),p=z.object({decision:z.enum(["approved","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await reviewGstHsnBackfillRequest(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/reports/gst-purchase-hsn-summary",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  if(p.data.to<p.data.from)return res.status(400).json({error:"INVALID_DATE_RANGE"});
  return res.json({data:await getGstPurchaseHsnSummary(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/reports/gst-return-preparation-pack",requireTenantPermission("finance.journal.read"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const result=await exportGstReturnPreparationPack(req.tenant!.tenantId,req.auth!.userId,p.data);
  res.setHeader("content-type","application/json; charset=utf-8");
  res.setHeader("content-disposition",`attachment; filename="${result.fileName}"`);
  res.setHeader("x-export-sha256",result.sha256);
  res.setHeader("x-export-id",result.exportId);
  res.setHeader("x-export-row-count",String(result.rowCount));
  return res.status(200).send(result.content);
 }catch(e){return next(e);}
});

financeRouter.get("/finance/gsp-connectors",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await listGstGspConnectors(req.tenant!.tenantId),transportEnabled:false});}catch(e){return next(e);}
});
financeRouter.post("/finance/gsp-connectors",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({providerCode:z.string().trim().min(2).max(40).regex(/^[a-z][a-z0-9_-]+$/),displayName:z.string().trim().min(3).max(120),baseUrl:z.string().url().max(500),apiVersion:z.string().trim().max(40).nullable().optional(),clientId:z.string().min(3).max(240),clientSecret:z.string().min(12).max(1000)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createGstGspConnector(req.tenant!.tenantId,req.auth!.userId,p.data),transportEnabled:false});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gsp-connectors/:connectorId/review",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.connectorId),p=z.object({decision:z.enum(["approved","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await reviewGstGspConnector(req.tenant!.tenantId,req.auth!.userId,id.data,p.data),transportEnabled:false});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gsp-connectors/:connectorId/disable",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.connectorId),p=z.object({note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await disableGstGspConnector(req.tenant!.tenantId,req.auth!.userId,id.data,p.data.note),transportEnabled:false});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/gst-return-submissions",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await listGstReturnSubmissions(req.tenant!.tenantId),transportEnabled:false});}catch(e){return next(e);}
});
financeRouter.post("/finance/gst-return-submissions",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({connectorId:z.string().uuid(),returnType:z.enum(["GSTR-1","GSTR-3B"]),from:z.string().date(),to:z.string().date(),idempotencyKey:z.string().trim().min(8).max(160)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createGstReturnSubmission(req.tenant!.tenantId,req.auth!.userId,p.data),transportEnabled:false});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gst-return-submissions/:submissionId/review",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.submissionId),p=z.object({decision:z.enum(["approved_waiting_transport","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await reviewGstReturnSubmission(req.tenant!.tenantId,req.auth!.userId,id.data,p.data),transportEnabled:false});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/gst-return-submission-receipts",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({submissionId:z.string().uuid().optional()}).strict().safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listGstReturnSubmissionReceipts(req.tenant!.tenantId,p.data.submissionId),externalStatusVerified:false});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gst-return-submissions/:submissionId/receipts",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.submissionId),p=z.object({providerReference:z.string().trim().min(3).max(160),acknowledgementNumber:z.string().trim().max(160).nullable().optional(),acknowledgementDate:z.string().datetime().nullable().optional(),providerStatus:z.enum(["accepted","rejected","processing","unknown"]),responseSha256:z.string().regex(/^[a-fA-F0-9]{64}$/),evidenceReference:z.string().trim().min(4).max(240),operatorNote:z.string().trim().min(5).max(500),idempotencyKey:z.string().trim().min(8).max(160)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.status(201).json({data:await createGstReturnSubmissionReceipt(req.tenant!.tenantId,req.auth!.userId,id.data,p.data),externalStatusVerified:false});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gst-return-submission-receipts/:receiptId/review",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.receiptId),p=z.object({decision:z.enum(["recorded_unverified","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await reviewGstReturnSubmissionReceipt(req.tenant!.tenantId,req.auth!.userId,id.data,p.data),externalStatusVerified:false});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/gst-hsn-sac-catalogue",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({status:z.enum(["pending_review","approved","rejected"]).optional(),code:z.string().trim().min(4).max(8).optional(),classificationType:z.enum(["hsn","sac"]).optional()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listGstHsnSacCatalogue(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gst-hsn-sac-catalogue",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({classificationType:z.enum(["hsn","sac"]),code:z.string().regex(/^[0-9]{4}([0-9]{2}([0-9]{2})?)?$/),description:z.string().trim().min(3).max(300),uqcCode:z.string().trim().regex(/^[A-Za-z0-9]{2,12}$/).nullable().optional(),effectiveFrom:z.string().date(),effectiveTo:z.string().date().nullable().optional(),sourceAuthority:z.enum(["cbic","gstn","nic","other"]),sourceReference:z.string().trim().min(4).max(240)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createGstHsnSacCatalogueEntry(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gst-hsn-sac-catalogue/:catalogueId/review",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.catalogueId),p=z.object({decision:z.enum(["approved","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await reviewGstHsnSacCatalogueEntry(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/reports/gst-hsn-sac-catalogue-validation",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date(),storeId:z.string().uuid().optional()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await getGstHsnSacCatalogueValidation(req.tenant!.tenantId,{...p.data,storeId:p.data.storeId??null})});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/reports/gst-purchase-hsn-sac-catalogue-validation",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await getGstPurchaseHsnSacCatalogueValidation(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/gst-return-adjustments",requireTenantPermission("finance.invoice.manage"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listGstReturnAdjustments(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gst-return-adjustments",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({adjustmentType:z.enum(["customer_credit_note","customer_debit_note","supplier_credit_note","supplier_debit_note","prior_period_correction","advance_adjustment","other"]),
  taxSide:z.enum(["output","input"]),direction:z.enum(["increase","decrease"]),adjustmentDate:z.string().date(),returnPeriod:z.string().regex(/^[0-9]{4}-(0[1-9]|1[0-2])$/),
  originalReturnPeriod:z.string().regex(/^[0-9]{4}-(0[1-9]|1[0-2])$/).nullable().optional(),
  taxableMinor:z.string().regex(/^[0-9]{1,14}$/),cgstMinor:z.string().regex(/^[0-9]{1,14}$/),sgstMinor:z.string().regex(/^[0-9]{1,14}$/),
  igstMinor:z.string().regex(/^[0-9]{1,14}$/),cessMinor:z.string().regex(/^[0-9]{1,14}$/),
  hsnSacCode:z.string().regex(/^[0-9]{4}([0-9]{2}([0-9]{2})?)?$/).nullable().optional(),
  sourceReference:z.string().trim().min(2).max(180),evidenceReference:z.string().trim().min(4).max(240),
  note:z.string().trim().min(5).max(500),idempotencyKey:z.string().trim().min(12).max(160)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createGstReturnAdjustment(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gst-return-adjustments/:adjustmentId/review",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.adjustmentId),p=z.object({decision:z.enum(["approved","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await reviewGstReturnAdjustment(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});

financeRouter.get("/finance/gst-return-opening-balances",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({returnPeriod:z.string().regex(/^[0-9]{4}-(0[1-9]|1[0-2])$/).optional(),status:z.enum(["pending_review","approved","rejected"]).optional()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listGstReturnOpeningBalanceEvidence(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gst-return-opening-balances",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({returnPeriod:z.string().regex(/^[0-9]{4}-(0[1-9]|1[0-2])$/),asOfDate:z.string().date(),balanceType:z.enum(["electronic_cash_ledger","opening_tax_liability"]),
  igstMinor:z.string().regex(/^\d{1,14}$/),cgstMinor:z.string().regex(/^\d{1,14}$/),sgstMinor:z.string().regex(/^\d{1,14}$/),cessMinor:z.string().regex(/^\d{1,14}$/),interestMinor:z.string().regex(/^\d{1,14}$/).default("0"),lateFeeMinor:z.string().regex(/^\d{1,14}$/).default("0"),
  currencyCode:z.string().regex(/^[A-Z]{3}$/),sourceReference:z.string().trim().min(3).max(180),evidenceReference:z.string().trim().min(4).max(240),note:z.string().trim().min(5).max(500),idempotencyKey:z.string().trim().min(8).max(160)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createGstReturnOpeningBalanceEvidence(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gst-return-opening-balances/:evidenceId/review",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.evidenceId),p=z.object({decision:z.enum(["approved","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await reviewGstReturnOpeningBalanceEvidence(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/gst-return-period-readiness",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date(),returnType:z.enum(["GSTR-1","GSTR-3B"])}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await getGstReturnPeriodReadiness(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/gst-return-period-reviews",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date().optional(),to:z.string().date().optional(),returnType:z.enum(["GSTR-1","GSTR-3B"]).optional(),status:z.enum(["pending_review","approved","rejected"]).optional()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listGstReturnPeriodReviews(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gst-return-period-reviews",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date(),returnType:z.enum(["GSTR-1","GSTR-3B"]),acknowledgedWarnings:z.array(z.string().min(1).max(120)).max(50),acknowledgementNote:z.string().trim().min(10).max(500),idempotencyKey:z.string().trim().min(8).max(160)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createGstReturnPeriodReview(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gst-return-period-reviews/:reviewId/review",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.reviewId),p=z.object({decision:z.enum(["approved","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await reviewGstReturnPeriodReview(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/gst-itc-utilization/requests",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date().optional(),to:z.string().date().optional(),status:z.enum(["pending_review","approved","rejected"]).optional()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listGstItcUtilizationPreviewRequests(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gst-itc-utilization/requests",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date(),openingCreditLedger:z.object({igst:z.string().regex(/^[0-9]{1,14}$/),cgst:z.string().regex(/^[0-9]{1,14}$/),sgst:z.string().regex(/^[0-9]{1,14}$/),cess:z.string().regex(/^[0-9]{1,14}$/)}).strict(),
  openingCreditEvidenceReference:z.string().trim().min(4).max(240),igstCreditCrossSetoffOrder:z.enum(["cgst_first","sgst_first"]).default("cgst_first"),igstLiabilityCrossSetoffOrder:z.enum(["cgst_first","sgst_first"]).default("cgst_first"),idempotencyKey:z.string().trim().min(8).max(160)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createGstItcUtilizationPreviewRequest(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gst-itc-utilization/requests/:previewId/review",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.previewId),p=z.object({decision:z.enum(["approved","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await reviewGstItcUtilizationPreviewRequest(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/gst-itc-utilization/preview",requireTenantPermission("finance.invoice.manage"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date(),openingCreditLedger:z.object({igst:z.string().regex(/^[0-9]{1,14}$/),cgst:z.string().regex(/^[0-9]{1,14}$/),sgst:z.string().regex(/^[0-9]{1,14}$/),cess:z.string().regex(/^[0-9]{1,14}$/)}).strict(),
  openingCreditEvidenceReference:z.string().trim().min(4).max(240),igstCreditCrossSetoffOrder:z.enum(["cgst_first","sgst_first"]).default("cgst_first"),igstLiabilityCrossSetoffOrder:z.enum(["cgst_first","sgst_first"]).default("cgst_first")}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await previewGstItcUtilization(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/reports/gst-component-reconciliation",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await getGstComponentReconciliation(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/reports/supplier-tds-compliance-pack",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const result=await exportSupplierTdsCompliancePack(req.tenant!.tenantId,req.auth!.userId,p.data);
  res.setHeader("content-type","application/json; charset=utf-8");
  res.setHeader("content-disposition",`attachment; filename="${result.fileName}"`);
  res.setHeader("x-export-sha256",result.sha256);
  res.setHeader("x-export-id",result.exportId);
  res.setHeader("x-export-row-count",String(result.rowCount));
  return res.status(200).send(result.content);
 }catch(e){return next(e);}
});
financeRouter.get("/finance/reports/financial-summary",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().date(),to:z.string().date(),storeId:z.string().uuid().optional()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  if(p.data.to<p.data.from)return res.status(400).json({error:"INVALID_DATE_RANGE"});
  return res.json({data:await financialStatement(req.tenant!.tenantId,{...p.data,storeId:p.data.storeId??null})});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoices/:invoiceId/credit-notes",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({creditNoteNumber:z.string().trim().min(1).max(100),creditDate:z.string().date(),
  reason:z.string().trim().min(5).max(500),idempotencyKey:z.string().min(12).max(120),
  allocations:z.array(z.object({matchId:z.string().uuid(),supplierReturnReceiptLineId:z.string().uuid(),quantity:z.string().regex(/^\\d{1,12}(\\.\\d{1,3})?$/)}).strict()).min(1).max(100)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await issueSupplierCreditNote(req.tenant!.tenantId,req.auth!.userId,{...p.data,invoiceId:req.params.invoiceId})});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoices/:invoiceId/debit-note-claims",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({claimNumber:z.string().trim().min(1).max(100),claimDate:z.string().date(),reason:z.string().trim().min(5).max(500),
  idempotencyKey:z.string().min(12).max(120),allocations:z.array(z.object({matchId:z.string().uuid(),
   supplierReturnReceiptLineId:z.string().uuid(),quantity:z.string().regex(/^\\d{1,12}(\\.\\d{1,3})?$/)}).strict()).min(1).max(100)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createSupplierDebitNoteClaim(req.tenant!.tenantId,req.auth!.userId,{...p.data,invoiceId:req.params.invoiceId})});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-invoices/:invoiceId/debit-note-claims",requireTenantPermission("finance.invoice.manage"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierDebitNoteClaims(req.tenant!.tenantId,req.params.invoiceId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-debit-note-claims/:claimId/response",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({decision:z.enum(["acknowledge","reject"]),note:z.string().trim().min(5).max(500),reference:z.string().max(160).nullable().optional()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await respondToSupplierDebitNoteClaim(req.tenant!.tenantId,req.auth!.userId,req.params.claimId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-debit-note-claims/:claimId/settlements",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({creditNoteId:z.string().uuid(),idempotencyKey:z.string().min(12).max(120),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await settleSupplierDebitNoteClaim(req.tenant!.tenantId,req.auth!.userId,req.params.claimId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-invoices/:invoiceId/credit-notes",requireTenantPermission("finance.invoice.manage"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierCreditNotes(req.tenant!.tenantId,req.params.invoiceId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoices/:invoiceId/approval",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.invoiceId),p=z.object({decision:z.enum(["approved","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await reviewSupplierInvoice(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});}catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-invoices",requireTenantPermission("finance.invoice.manage"),async(req,res,next)=>{
 try{const p=z.object({status:z.enum(["draft","posted","partially_paid","paid","void"]).optional(),
  limit:z.coerce.number().int().min(1).max(500).default(100)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listSupplierInvoices(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoices",requireTenantPermission("finance.invoice.manage"),async(req,res,next)=>{
 try{const p=z.object({supplierId:z.string().uuid(),warehouseId:z.string().uuid().nullable().optional(),invoiceNumber:z.string().trim().min(1).max(100),
  invoiceDate:z.string().date(),dueDate:z.string().date().nullable().optional(),currencyCode:z.string().regex(/^[A-Z]{3}$/),
  notes:z.string().max(500).nullable().optional(),
  lines:z.array(z.object({description:z.string().trim().min(2).max(300),accountCode:z.string().min(1).max(24),
   taxableMinor:z.string().regex(/^\d{1,14}$/),taxMinor:z.string().regex(/^\d{1,14}$/),
   cgstMinor:z.string().regex(/^\d{1,14}$/).optional(),sgstMinor:z.string().regex(/^\d{1,14}$/).optional(),
   igstMinor:z.string().regex(/^\d{1,14}$/).optional(),cessMinor:z.string().regex(/^\d{1,14}$/).optional(),hsnSacCode:z.string().regex(/^[0-9]{4}([0-9]{2}([0-9]{2})?)?$/).nullable().optional(),uqcCode:z.string().trim().regex(/^[A-Za-z0-9]{2,12}$/).nullable().optional(),reverseCharge:z.boolean().optional()}).strict()).min(1).max(100)
 }).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createSupplierInvoice(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoices/:invoiceId/payments",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const invoiceId=z.string().uuid().safeParse(req.params.invoiceId),p=z.object({paymentDate:z.string().date(),amountMinor:z.string().regex(/^\\d{1,14}$/),
  paymentAccountCode:z.string().min(2).max(24),reference:z.string().max(160).nullable().optional(),idempotencyKey:z.string().min(12).max(120),
  tdsBaseMinor:z.string().regex(/^\\d{1,14}$/).default("0"),tdsSection:z.string().trim().min(3).max(20).optional(),
  tdsRateBasisPoints:z.number().int().min(0).max(10000).default(0),tdsAccountCode:z.string().min(2).max(24).optional(),
  tdsCertificateNumber:z.string().max(100).optional(),tdsRuleId:z.string().uuid().optional()}).strict().safeParse(req.body);
  if(!invoiceId.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.status(202).json({data:await createSupplierPaymentApprovalRequest(req.tenant!.tenantId,req.auth!.userId,{...p.data,invoiceId:invoiceId.data})});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-invoice-rcm-review-queue",requireTenantPermission("finance.invoice.manage"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierInvoiceRcmReviewQueue(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoice-lines/:lineId/rcm-review",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.lineId),p=z.object({decision:z.enum(["applicable","not_applicable"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await reviewSupplierInvoiceRcmLine(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoice-lines/:lineId/rcm-assessment",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.lineId),p=z.object({
  taxableBaseMinor:z.string().regex(/^\\d{1,14}$/),cgstMinor:z.string().regex(/^\\d{1,14}$/),sgstMinor:z.string().regex(/^\\d{1,14}$/),
  igstMinor:z.string().regex(/^\\d{1,14}$/),cessMinor:z.string().regex(/^\\d{1,14}$/),
  itcTreatment:z.enum(["eligible","ineligible"]),calculationReference:z.string().trim().min(4).max(240),note:z.string().trim().min(5).max(500)
 }).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.status(201).json({data:await createSupplierInvoiceRcmAssessment(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoice-lines/:lineId/rcm-journal",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.lineId),account=z.object({liabilityAccountCode:z.string().trim().min(2).max(24),offsetAccountCode:z.string().trim().min(2).max(24)}).strict();
  const p=z.object({accounts:z.object({cgst:account,sgst:account,igst:account,cess:account}).strict()}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.status(201).json({data:await postSupplierInvoiceRcmAssessmentJournal(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-invoice-rcm-payment-requests",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierInvoiceRcmPaymentRequests(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoice-rcm-payment-requests",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({challanReference:z.string().trim().min(4).max(120),paymentReference:z.string().trim().min(4).max(120),
  paymentDate:z.string().date(),bankAccountCode:z.string().trim().min(2).max(24),
  allocations:z.array(z.object({assessmentId:z.string().uuid().nullable().optional(),liabilityAccountCode:z.string().trim().min(2).max(24),amountMinor:z.string().regex(/^[0-9]{1,14}$/)}).strict()).min(1).max(20)
 }).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createSupplierInvoiceRcmPaymentRequest(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoice-rcm-payment-requests/:requestId/review",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.requestId),p=z.object({decision:z.enum(["approved","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await reviewSupplierInvoiceRcmPaymentRequest(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-tds-outstanding-liabilities",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await listOutstandingSupplierTdsLiabilityAccounts(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-tds-payment-requests",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierTdsPaymentRequests(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-tds-payment-requests",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({challanReference:z.string().trim().min(4).max(120),paymentReference:z.string().trim().min(4).max(120),
  paymentDate:z.string().date(),bankAccountCode:z.string().trim().min(2).max(24),
  allocations:z.array(z.object({liabilityAccountId:z.string().uuid(),amountMinor:z.string().regex(/^\\d{1,14}$/)}).strict()).min(1).max(20)
 }).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createSupplierTdsPaymentRequest(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-tds-payment-requests/:requestId/review",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.requestId),p=z.object({decision:z.enum(["approved","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await reviewSupplierTdsPaymentRequest(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-invoice-itc-review-queue",requireTenantPermission("finance.invoice.manage"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierInvoiceItcReviewQueue(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoice-lines/:lineId/itc-review",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.lineId),p=z.object({decision:z.enum(["eligible","ineligible","blocked"]),evidenceReference:z.string().trim().min(4).max(240),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await reviewSupplierInvoiceItcLine(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-invoice-itc-reversal-requests",requireTenantPermission("finance.invoice.manage"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierInvoiceItcReversalRequests(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoice-lines/:lineId/itc-reversal-requests",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.lineId),p=z.object({reasonCode:z.enum(["blocked_credit","supplier_unpaid_180_days","goods_returned","supplier_credit_note","other"]),
  cgstMinor:z.string().regex(/^\d{1,14}$/),sgstMinor:z.string().regex(/^\d{1,14}$/),igstMinor:z.string().regex(/^\d{1,14}$/),cessMinor:z.string().regex(/^\d{1,14}$/),
  evidenceReference:z.string().trim().min(4).max(240),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.status(201).json({data:await createSupplierInvoiceItcReversalRequest(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoice-itc-reversal-requests/:requestId/review",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.requestId),p=z.object({decision:z.enum(["approved","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await reviewSupplierInvoiceItcReversalRequest(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-invoice-itc-reversal-requests/:requestId/post",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.requestId),p=z.object({postingDate:z.string().date(),offsetAccountCode:z.string().trim().min(2).max(24),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.status(201).json({data:await postSupplierInvoiceItcReversalJournal(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});

financeRouter.get("/finance/supplier-tds-certificates",requireTenantPermission("finance.invoice.manage"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierTdsCertificates(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-tds-certificates",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({supplierId:z.string().uuid(),sectionCode:z.string().trim().min(2).max(20),certificateNumber:z.string().trim().min(1).max(100),
  authorizedRateBasisPoints:z.number().int().min(0).max(10000),maxBaseMinor:z.string().regex(/^\\d{1,16}$/).nullable().optional(),
  validFrom:z.string().date(),validTo:z.string().date(),evidenceReference:z.string().trim().min(4).max(500)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createSupplierTdsCertificate(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-tds-certificates/:certificateId/verify",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.certificateId),p=z.object({note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await verifySupplierTdsCertificate(req.tenant!.tenantId,req.auth!.userId,id.data,p.data.note)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-tds-certificates/:certificateId/revoke",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.certificateId),p=z.object({note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await revokeSupplierTdsCertificate(req.tenant!.tenantId,req.auth!.userId,id.data,p.data.note)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-tds-certificates/:certificateId/documents",requireTenantPermission("finance.invoice.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.certificateId);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await listSupplierTdsCertificateDocuments(req.tenant!.tenantId,id.data)});}catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-tds-certificate-documents/:documentId/review",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.documentId),p=z.object({decision:z.enum(["accepted","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.json({data:await reviewSupplierTdsCertificateDocument(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});}catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-tds-certificate-documents/:documentId/content",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.documentId);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});const file=await getSupplierTdsCertificateDocument(req.tenant!.tenantId,id.data);res.setHeader("Content-Type",file.mimeType);res.setHeader("Content-Disposition","attachment; filename=\""+file.fileName.replace(/[^A-Za-z0-9._ -]/g,"_")+"\"");return res.send(file.content);}catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-tds-rules",requireTenantPermission("finance.invoice.manage"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierTdsRules(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-tds-rules",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({sectionCode:z.string().trim().min(2).max(20),description:z.string().trim().min(3).max(240),
  rateBasisPoints:z.number().int().min(1).max(10000),thresholdMinor:z.string().regex(/^\\d{1,16}$/),
  effectiveFrom:z.string().date(),effectiveTo:z.string().date().nullable().optional(),liabilityAccountCode:z.string().trim().min(2).max(24),enabled:z.boolean().optional()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createSupplierTdsRule(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-tds-rules/preview",requireTenantPermission("finance.invoice.manage"),async(req,res,next)=>{
 try{const p=z.object({sectionCode:z.string().trim().min(2).max(20),paymentDate:z.string().date(),supplierId:z.string().uuid(),taxableBaseMinor:z.string().regex(/^\\d{1,16}$/)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await previewSupplierTds(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-tds-register.csv",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{
  const p=z.object({fromDate:z.string().date(),toDate:z.string().date(),sectionCode:z.string().trim().min(2).max(20).optional(),supplierId:z.string().uuid().optional()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const result=await exportSupplierTdsRegister(req.tenant!.tenantId,req.auth!.userId,p.data);
  res.setHeader("content-type","text/csv; charset=utf-8");
  res.setHeader("content-disposition",`attachment; filename="${result.fileName}"`);
  res.setHeader("x-export-sha256",result.sha256);
  res.setHeader("x-export-row-count",String(result.rowCount));
  return res.status(200).send(result.csv);
 }catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-tds-filing-readiness",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{
  const p=z.object({fromDate:z.string().date(),toDate:z.string().date()}).strict().safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await getSupplierTdsFilingReadiness(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/supplier-payment-requests",requireTenantPermission("finance.invoice.manage"),async(req,res,next)=>{
 try{return res.json({data:await listSupplierPaymentApprovalRequests(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.post("/finance/supplier-payment-requests/:requestId/approval",requireTenantPermission("finance.invoice.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.requestId),p=z.object({decision:z.enum(["approved","rejected"]),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await reviewSupplierPaymentApprovalRequest(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/settlements",requireTenantPermission("finance.settlement.manage"),async(req,res,next)=>{
 try{const p=z.object({status:z.enum(["draft","reconciled"]).optional(),
  limit:z.coerce.number().int().min(1).max(500).default(100)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listSettlements(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/settlements",requireTenantPermission("finance.settlement.manage"),async(req,res,next)=>{
 try{const p=z.object({providerCode:z.string().trim().min(2).max(60),settlementReference:z.string().trim().min(2).max(160),
  settlementDate:z.string().date(),currencyCode:z.string().regex(/^[A-Z]{3}$/),grossMinor:z.string().regex(/^\d{1,14}$/),refundMinor:z.string().regex(/^\d{1,14}$/).default("0"),
  feeMinor:z.string().regex(/^\d{1,14}$/),feeTaxMinor:z.string().regex(/^\d{1,14}$/),
  bankAccountCode:z.string().min(2).max(24),
  items:z.array(z.object({sourceType:z.enum(["pos_tender","commerce_payment","pos_refund"]),sourceId:z.string().uuid(),amountMinor:z.string().regex(/^\d{1,14}$/).optional()}).strict()).min(1).max(500)
 }).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createSettlement(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/settlements/:batchId/reconcile",requireTenantPermission("finance.settlement.manage"),requireRecentMfa,async(req,res,next)=>{
 try{return res.json({data:await reconcileSettlement(req.tenant!.tenantId,req.auth!.userId,req.params.batchId)});}catch(e){return next(e);}
});
financeRouter.get("/finance/inventory-moving-average-costs",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({warehouseId:z.string().uuid().optional(),locationId:z.string().uuid().optional(),variantId:z.string().uuid().optional(),coverageStatus:z.enum(["complete","partial","overallocated","mixed_currency","unavailable"]).optional()}).strict().safeParse(req.query);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await listMovingAverageCosts(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/inventory-valuations",requireTenantPermission("finance.valuation.manage"),async(req,res,next)=>{
 try{const p=z.object({warehouseId:z.string().uuid(),valuationDate:z.string().date(),
  method:z.enum(["weighted_average","fifo_import","manual"]),currencyCode:z.string().regex(/^[A-Z]{3}$/),
  lines:z.array(z.object({variantId:z.string().uuid(),quantity:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/),
   unitCostMinor:z.string().regex(/^\d{1,14}$/)}).strict()).min(1).max(10000)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await postInventoryValuation(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/inventory-valuations/from-batch-cost-layers",requireTenantPermission("finance.valuation.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({warehouseId:z.string().uuid(),valuationDate:z.string().date()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await postInventoryValuationFromBatchCosts(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/marketplace-commissions",requireTenantPermission("finance.commission.manage"),async(req,res,next)=>{
 try{const p=z.object({limit:z.coerce.number().int().min(1).max(500).default(100)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listMarketplaceCommissions(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/marketplace-commission-policies",requireTenantPermission("finance.commission.manage"),async(req,res,next)=>{
 try{const p=z.object({storeId:z.string().uuid(),basisPoints:z.number().int().min(0).max(5000),
  effectiveFrom:z.string().date(),effectiveTo:z.string().date().nullable().optional()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  if(p.data.effectiveTo&&p.data.effectiveTo<p.data.effectiveFrom)return res.status(400).json({error:"INVALID_EFFECTIVE_RANGE"});
  return res.status(201).json({data:await createCommissionPolicy(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/marketplace-commissions/:commissionId/payments",requireTenantPermission("finance.commission.manage"),async(req,res,next)=>{
 try{const p=z.object({paymentDate:z.string().date(),amountMinor:z.string().regex(/^\\d{1,14}$/),
  paymentAccountCode:z.string().min(2).max(24),idempotencyKey:z.string().min(12).max(120)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await payMarketplaceCommission(req.tenant!.tenantId,req.auth!.userId,
   {...p.data,commissionId:req.params.commissionId})});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/marketplace-commissions/:orderId/accrue",requireTenantPermission("finance.commission.manage"),async(req,res,next)=>{
 try{return res.status(201).json({data:await accrueMarketplaceCommission(req.tenant!.tenantId,req.auth!.userId,req.params.orderId)});}
 catch(e){return next(e);}
});

financeRouter.get("/finance/accounting-exports",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({limit:z.coerce.number().int().min(1).max(500).default(100)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listAccountingExportRuns(req.tenant!.tenantId,p.data.limit)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/accounting-exports/:pack",requireTenantPermission("finance.journal.read"),requireRecentMfa,async(req,res,next)=>{
 try{
  const p=z.object({from:z.string().date(),to:z.string().date(),companyName:z.string().trim().min(1).max(120).optional()}).strict().safeParse(req.query);
  const pack=z.enum(["trial-balance","journal-register","tally-vouchers","zoho-journals","gst-purchase-register","gst-sales-register","tds-register","provider-settlements"]).safeParse(req.params.pack);
  if(!p.success||!pack.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  if(p.data.to<p.data.from)return res.status(400).json({error:"INVALID_EXPORT_DATE_RANGE"});
  const file=await createAccountingExport(req.tenant!.tenantId,req.auth!.userId,pack.data,p.data);
  res.setHeader("Content-Disposition",'attachment; filename="'+file.filename+'"');
  res.setHeader("X-Export-SHA256",file.sha256);res.setHeader("X-Export-Row-Count",String(file.rowCount));
  return res.type(file.contentType).send(file.content);
 }catch(e){return next(e);}
});

financeRouter.use(chargebackFinanceRouter);

financeRouter.post("/finance/commerce-exchange-quotes/:quoteId/post-return-accounting",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.quoteId);if(!id.success)return res.status(400).json({error:"INVALID_EXCHANGE_QUOTE_ID"});
 return res.json({data:await postExchangeInspectionReturnAccounting(req.tenant!.tenantId,req.auth!.userId,id.data)});
 }catch(e){return next(e);}
});

financeRouter.post("/finance/commerce-exchange-quotes/:quoteId/post-replacement-sale",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.quoteId);if(!id.success)return res.status(400).json({error:"INVALID_EXCHANGE_QUOTE_ID"});
 return res.json({data:await postExchangeReplacementSaleJournal(req.tenant!.tenantId,req.auth!.userId,id.data)});
 }catch(e){return next(e);}
});

financeRouter.post("/finance/commerce-exchange-quotes/:quoteId/post-accounting-bundle",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.quoteId);if(!id.success)return res.status(400).json({error:"INVALID_EXCHANGE_QUOTE_ID"});
 return res.json({data:await postExchangeAccountingBundle(req.tenant!.tenantId,req.auth!.userId,id.data)});}catch(e){return next(e);}
});
financeRouter.get("/finance/commerce-exchange-accounting-orchestrations",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({limit:z.coerce.number().int().min(1).max(100).default(50)}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 return res.json({data:await listExchangeAccountingOrchestrations(req.tenant!.tenantId,p.data.limit)});}catch(e){return next(e);}
});

financeRouter.get("/finance/commerce-exchange-reconciliation",requireTenantPermission("finance.journal.read"),async(req,res,next)=>{
 try{const p=z.object({limit:z.coerce.number().int().min(1).max(200).default(100)}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 return res.json({data:await listExchangeLifecycleReconciliation(req.tenant!.tenantId,p.data.limit)});}catch(e){return next(e);}
});

financeRouter.post("/finance/commerce-exchange-quotes/:quoteId/reconcile-settlement",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.quoteId);if(!id.success)return res.status(400).json({error:"INVALID_EXCHANGE_QUOTE_ID"});
 return res.json({data:await reconcileExchangeSettlementPaymentForFinance(req.tenant!.tenantId,req.auth!.userId,id.data)});}catch(e){return next(e);}
});
financeRouter.post("/finance/commerce-exchange-quotes/:quoteId/dispatch-or-reconcile-refund",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.quoteId);if(!id.success)return res.status(400).json({error:"INVALID_EXCHANGE_QUOTE_ID"});
 return res.json({data:await dispatchOrReconcileExchangeSettlementRefundForFinance(req.tenant!.tenantId,req.auth!.userId,id.data)});}catch(e){return next(e);}
});
financeRouter.post("/finance/commerce-exchange-quotes/:quoteId/reopen-refund-after-review",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.quoteId);const p=z.object({note:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);
 if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 return res.json({data:await reopenExchangeSettlementRefundAfterReviewForFinance(req.tenant!.tenantId,req.auth!.userId,id.data,p.data.note)});
 }catch(e){return next(e);}
});
financeRouter.get("/finance/commerce-exchange-refund-reopen-requests",requireTenantPermission("finance.journal.manage"),async(req,res,next)=>{
 try{return res.json({data:await listExchangeSettlementRefundReopenRequestsForFinance(req.tenant!.tenantId)});}catch(e){return next(e);}
});
financeRouter.get("/finance/commerce-exchange-quotes/:quoteId/reopen-refund-history",requireTenantPermission("finance.journal.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.quoteId);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 return res.json({data:await listExchangeSettlementRefundReopenHistoryForFinance(req.tenant!.tenantId,id.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/commerce-exchange-refund-reopen-requests/:requestId/review",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.requestId);const p=z.object({decision:z.enum(["approved","rejected"]),note:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);
 if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 return res.json({data:await reviewExchangeSettlementRefundReopenRequestForFinance(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
financeRouter.post("/finance/commerce-exchange-accounting-orchestrations/process-due",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({limit:z.number().int().min(1).max(25).default(10)}).strict().safeParse(req.body??{});
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await processExchangeAccountingBacklog(req.tenant!.tenantId,req.auth!.userId,p.data.limit)});
 }catch(e){return next(e);}
});

financeRouter.post("/finance/commerce-exchange-quotes/:quoteId/retry-accounting",requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.quoteId);if(!id.success)return res.status(400).json({error:"INVALID_EXCHANGE_QUOTE_ID"});
 return res.json({data:await retryDeadLetteredExchangeAccounting(req.tenant!.tenantId,req.auth!.userId,id.data)});}catch(e){return next(e);}
});

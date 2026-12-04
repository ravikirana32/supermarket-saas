import { Router } from "express";
import { createHmac,timingSafeEqual,createHash } from "node:crypto";
import { z } from "zod";
import { requireAuth, requireRecentMfa } from "../auth/middleware.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { createAdjustment,createAtomicExchange,getExchangeReceipt,quoteExchange,createRefundIntent,confirmRefundFromAdapter,failRefundFromAdapter,confirmCashRefund,failCashRefund,
 listProviderCallbackReconciliationCases,resolveProviderCallbackReconciliationCase } from "./advanced-service.js";
import { env } from "../config/env.js";
import { applyLateCaptureRefundCallback } from "./late-capture-refund-callback-service.js";
import { retryLateCaptureRefund } from "./late-capture-refund-retry-service.js";
import { importProviderSettlementStatement,getProviderSettlementBatch,reconcileProviderSettlementStatement,resolveProviderSettlementEntry } from "./provider-settlement-service.js";
import { parseProviderSettlementStatement } from "./provider-settlement-adapters.js";
import { uploadRefundDisputeEvidence, listRefundDisputeEvidenceFiles } from "./refund-dispute-evidence-storage.js";
import {getRefundDisputeEvidenceRetention,updateRefundDisputeEvidenceRetentionPolicy,setRefundDisputeEvidenceLegalHold,processRefundDisputeEvidenceRetention} from "./refund-dispute-evidence-retention-service.js";
import { issueCustomerCreditNote, listCustomerCreditNotes } from "./customer-credit-service.js";
import { submitRefundDisputeEvidence, listRefundDisputeEvidenceSubmissions, listRefundDisputeEvidenceSubmissionEvents, reconcileRefundDisputeEvidenceSubmission, listStaleRefundDisputeEvidenceSubmissions, getRefundDisputeEvidenceDownloadUrl, createRefundDisputeEvidenceReferenceRecoveryRequest, listRefundDisputeEvidenceReferenceRecoveryRequests, reviewRefundDisputeEvidenceReferenceRecoveryRequest } from "./refund-dispute-evidence-submission.js";
import { scheduleRefundRetry,listRefundRetryJobs,listRefundRetryJobEvents,requeueRefundRetryJob,reconcileRefundRetryJob,createRefundDispute,transitionRefundDispute,listRefundDisputes,syncRefundDisputeProviderSnapshot,appendRefundDisputeEvidence,listRefundDisputeEvents,generateRefundDisputeDeadlineAlerts,listRefundDisputeDeadlineAlerts,acknowledgeRefundDisputeDeadlineAlert } from "./refund-recovery-service.js";
export const billingAdvancedRouter=Router();
billingAdvancedRouter.use((req,res,next)=>{
 // Signed provider webhooks carry an explicit tenantId and are isolated by the
 // callback service's withTenantTransaction; all operator routes stay session-authenticated.
 if(req.path.startsWith("/billing/late-capture-refunds/payment-adapter/"))return next();
 return requireAuth(req,res,error=>error?next(error):resolveTenantContext(req,res,next));
});

billingAdvancedRouter.post("/billing/customer-credit-notes",requireRecentMfa,
 requireTenantPermission("billing.customer.credit.manage"),async(req,res,next)=>{
 try{
  const p=z.object({adjustmentId:z.string().uuid(),amountMinor:z.string().regex(/^[1-9]\d{0,13}$/),
   idempotencyKey:z.string().regex(/^[A-Za-z0-9._:-]{12,80}$/),reason:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await issueCustomerCreditNote(req.tenant!.tenantId,req.auth!.userId,p.data);
  return res.status(data.replayed?200:201).json({data});
 }catch(e){return next(e);}
});

billingAdvancedRouter.get("/billing/customers/:customerId/credit-notes",
 requireTenantPermission("billing.bill.read"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.customerId);
  const storeId=req.query.storeId===undefined?undefined:z.string().uuid().parse(req.query.storeId);
  if(!id.success)return res.status(400).json({error:"INVALID_CUSTOMER_ID"});
  return res.json({data:await listCustomerCreditNotes(req.tenant!.tenantId,id.data,storeId)});
 }catch(e){return next(e);}
});


billingAdvancedRouter.post("/billing/provider-settlement-statements/preview",
 requireTenantPermission("billing.provider.settlement.import"),async(req,res,next)=>{
 try{
  const p=z.object({providerCode:z.string().trim().min(2).max(60),format:z.enum(["normalized_csv","stripe_balance_csv"]),
   csv:z.string().min(10).max(5_000_000)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  try{return res.json({data:parseProviderSettlementStatement(p.data)});}
  catch(error){return res.status(400).json({error:error instanceof Error?error.message:"INVALID_PROVIDER_STATEMENT"});}
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/provider-settlement-statements",requireRecentMfa,
 requireTenantPermission("billing.provider.settlement.import"),async(req,res,next)=>{
 try{
  const p=z.object({providerCode:z.string().trim().min(2).max(60),statementReference:z.string().trim().min(3).max(160),
   idempotencyKey:z.string().regex(/^[A-Za-z0-9._:-]{12,120}$/),entries:z.array(z.object({
    lineNumber:z.number().int().positive(),providerReference:z.string().trim().min(1).max(160),direction:z.enum(["credit","debit"]),
    amountMinor:z.string().regex(/^[1-9]\d{0,13}$/),currencyCode:z.string().regex(/^[A-Za-z]{3}$/),
    occurredAt:z.string().datetime().nullable().optional(),description:z.string().max(500).nullable().optional()
   })).min(1).max(1000)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  if(new Set(p.data.entries.map(x=>x.lineNumber)).size!==p.data.entries.length)return res.status(400).json({error:"DUPLICATE_STATEMENT_LINE_NUMBER"});
  const data=await importProviderSettlementStatement(req.tenant!.tenantId,req.auth!.userId,p.data);
  return res.status(data.replayed?200:201).json({data});
 }catch(e){return next(e);}
});
billingAdvancedRouter.get("/billing/provider-settlement-statements/:batchId",requireTenantPermission("billing.provider.settlement.import"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.batchId);if(!id.success)return res.status(400).json({error:"INVALID_BATCH_ID"});
  return res.json({data:await getProviderSettlementBatch(req.tenant!.tenantId,id.data)});
 }catch(e){return next(e);}
});
billingAdvancedRouter.post("/billing/provider-settlement-statements/:batchId/entries/:lineNumber/resolve",requireRecentMfa,
 requireTenantPermission("billing.provider.settlement.resolve"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.batchId),line=z.coerce.number().int().positive().max(10000).safeParse(req.params.lineNumber);
  if(!id.success||!line.success)return res.status(400).json({error:"INVALID_STATEMENT_LINE"});
  const p=z.object({ownerType:z.enum(["payment","refund"]),ownerId:z.string().uuid(),
   note:z.string().trim().min(8).max(500),evidenceReference:z.string().trim().min(3).max(160)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await resolveProviderSettlementEntry(req.tenant!.tenantId,req.auth!.userId,id.data,line.data,p.data);
  return res.status(data.replayed?200:201).json({data});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/provider-settlement-statements/:batchId/reconcile",requireRecentMfa,
 requireTenantPermission("billing.provider.settlement.reconcile"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.batchId);if(!id.success)return res.status(400).json({error:"INVALID_BATCH_ID"});
  const p=z.object({settlementDate:z.string().date(),bankAccountCode:z.string().trim().min(2).max(24),
   bankDepositReference:z.string().trim().min(3).max(160),reportedNetPayoutMinor:z.string().regex(/^[1-9]\d{0,13}$/),
   bankDepositAmountMinor:z.string().regex(/^[1-9]\d{0,13}$/),feeMinor:z.string().regex(/^\d{1,14}$/),
   feeTaxMinor:z.string().regex(/^\d{1,14}$/)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await reconcileProviderSettlementStatement(req.tenant!.tenantId,req.auth!.userId,id.data,p.data);
  return res.status(data.replayed?200:201).json({data});
 }catch(e){return next(e);}
});

billingAdvancedRouter.get("/billing/provider-reconciliation",requireTenantPermission("billing.provider.reconcile"),async(req,res,next)=>{
 try{
  const status=z.enum(["open","resolved","rejected"]).optional().parse(req.query.status);
  const ownerType=z.enum(["payment","refund"]).optional().parse(req.query.ownerType);
  const limit=z.coerce.number().int().min(1).max(200).optional().parse(req.query.limit);
  return res.json({data:await listProviderCallbackReconciliationCases(req.tenant!.tenantId,{status,ownerType,limit})});
 }catch(e){return next(e);}
});
billingAdvancedRouter.post("/billing/provider-reconciliation/:caseId/resolve",requireRecentMfa,
 requireTenantPermission("billing.provider.reconcile"),async(req,res,next)=>{
 try{
  const p=z.object({outcome:z.enum(["resolved","rejected"]),note:z.string().trim().min(5).max(500),
   reference:z.string().trim().min(3).max(160).nullable().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await resolveProviderCallbackReconciliationCase(req.tenant!.tenantId,req.auth!.userId,req.params.caseId,p.data)});
 }catch(e){return next(e);}
});


billingAdvancedRouter.post("/billing/exchanges",requireTenantPermission("billing.adjustment.create"),
 requireTenantPermission("pos.supervisor.approve"),requireTenantPermission("billing.checkout.create"),
 requireTenantPermission("pos.terminal.use"),requireTenantPermission("billing.refund.manage"),async(req,res,next)=>{
 try{
  const checkoutSchema=z.object({
   storeId:z.string().uuid(),warehouseId:z.string().uuid(),stockLocationId:z.string().uuid(),
   terminalId:z.string().uuid().nullable().optional(),idempotencyKey:z.string().min(12).max(120),
   customerReference:z.string().max(120).nullable().optional(),promotionCode:z.string().max(60).nullable().optional(),
   promotionCodes:z.array(z.string().min(2).max(60)).max(3).optional(),
   lines:z.array(z.object({variantId:z.string().uuid(),quantity:z.string().regex(/^\d{1,9}(\.\d{1,3})?$/)})).min(1).max(100),
   tenders:z.array(z.object({method:z.enum(["cash","upi","card","external","store_credit"]),amountMinor:z.string().regex(/^\d{1,14}$/),
    providerCode:z.string().min(2).max(60).nullable().optional(),storeCreditNoteId:z.string().uuid().nullable().optional(),
    idempotencyKey:z.string().min(8).max(120)})).max(5)
  });
  const p=z.object({
   idempotencyKey:z.string().min(12).max(100),
   adjustment:z.object({billId:z.string().uuid(),storeId:z.string().uuid(),reasonCode:z.string().min(2).max(40),
    reason:z.string().min(5).max(500),lines:z.array(z.object({billLineId:z.string().uuid(),
     quantity:z.string().regex(/^\d{1,12}(\.\d{1,3})?$/),disposition:z.enum(["sellable","damaged","quarantine","no_restock"])})).min(1).max(100)}),
   checkout:checkoutSchema,
   refund:z.object({method:z.enum(["cash","upi","card","external"]),
    currencyCode:z.string().length(3),providerCode:z.string().max(60).nullable().optional(),
    tenderId:z.string().uuid(),cashShiftId:z.string().uuid().nullable().optional()}).optional()
  }).superRefine((v,ctx)=>{
   if(v.adjustment.storeId!==v.checkout.storeId)ctx.addIssue({code:z.ZodIssueCode.custom,path:["checkout","storeId"],message:"Exchange legs must use the same store"});
  }).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await createAtomicExchange(req.tenant!.tenantId,req.auth!.userId,{
   idempotencyKey:p.data.idempotencyKey,
   adjustment:{...p.data.adjustment,type:"exchange",supervisorId:req.auth!.userId,
    idempotencyKey:`${p.data.idempotencyKey}:return`},
   checkout:{...p.data.checkout,customerReference:p.data.checkout.customerReference??null,
    promotionCode:p.data.checkout.promotionCode??null,promotionCodes:p.data.checkout.promotionCodes??[],
    tenders:p.data.checkout.tenders.map(x=>({...x,providerCode:x.providerCode??null,storeCreditNoteId:x.storeCreditNoteId??null}))},
   refund:p.data.refund?{...p.data.refund,providerCode:p.data.refund.providerCode??null,
    idempotencyKey:`${p.data.idempotencyKey}:refund`}:undefined
  });
  return res.status(data.replayed?200:201).json({data});
 }catch(e){return next(e);}
});

billingAdvancedRouter.get("/billing/exchanges/:exchangeId/receipt",requireTenantPermission("billing.bill.read"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.exchangeId);
  if(!id.success)return res.status(400).json({error:"INVALID_EXCHANGE_ID"});
  return res.json({data:await getExchangeReceipt(req.tenant!.tenantId,id.data)});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/exchanges/quote",requireTenantPermission("billing.adjustment.create"),async(req,res,next)=>{
 try{
  const p=z.object({billId:z.string().uuid(),storeId:z.string().uuid(),returnLines:z.array(z.object({billLineId:z.string().uuid(),quantity:z.string().regex(/^\d{1,12}(\.\d{1,3})?$/),disposition:z.enum(["sellable","damaged","quarantine","no_restock"])})).min(1).max(100),replacementLines:z.array(z.object({variantId:z.string().uuid(),quantity:z.string().regex(/^\d{1,12}(\.\d{1,3})?$/)})).min(1).max(100)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await quoteExchange(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/adjustments",requireTenantPermission("billing.adjustment.create"),requireTenantPermission("pos.supervisor.approve"),async(req,res,next)=>{
 try{
  const p=z.object({billId:z.string().uuid(),storeId:z.string().uuid(),type:z.enum(["void","return","exchange"]),reasonCode:z.string().min(2).max(40),reason:z.string().min(5).max(500),idempotencyKey:z.string().min(12).max(120),lines:z.array(z.object({billLineId:z.string().uuid(),quantity:z.string().regex(/^\d{1,12}(\.\d{1,3})?$/),disposition:z.enum(["sellable","damaged","quarantine","no_restock"])})).min(1).max(100)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await createAdjustment(req.tenant!.tenantId,req.auth!.userId,{...p.data,supervisorId:req.auth!.userId});
  return res.status(data.replayed?200:201).json({data});
 }catch(e){return next(e);}
});
billingAdvancedRouter.post("/billing/refunds",requireTenantPermission("billing.refund.manage"),async(req,res,next)=>{
 try{
  const p=z.object({adjustmentId:z.string().uuid(),method:z.enum(["cash","upi","card","external"]),amountMinor:z.string().regex(/^\d{1,14}$/),currencyCode:z.string().length(3),providerCode:z.string().max(60).nullable().optional(),idempotencyKey:z.string().min(12).max(120),tenderId:z.string().uuid().nullable().optional(),cashShiftId:z.string().uuid().nullable().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createRefundIntent(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/refunds/cash-confirm",requireTenantPermission("billing.refund.confirm"),async(req,res,next)=>{
 try{
  const p=z.object({refundIntentId:z.string().uuid()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await confirmCashRefund(req.tenant!.tenantId,req.auth!.userId,p.data.refundIntentId)});
 }catch(e){return next(e);}
});
billingAdvancedRouter.post("/billing/refunds/payment-adapter/confirm",async(req,res,next)=>{
 try{
  if(!env.PAYMENT_ADAPTER_SECRET)return res.status(503).json({error:"PAYMENT_ADAPTER_NOT_CONFIGURED"});
  const raw=req.rawBody;const sig=String(req.header("x-payment-signature")??"").toLowerCase();
  if(!raw||!/^[a-f0-9]{64}$/.test(sig))return res.status(401).json({error:"PAYMENT_SIGNATURE_REQUIRED"});
  const expected=createHmac("sha256",env.PAYMENT_ADAPTER_SECRET).update(raw).digest(),supplied=Buffer.from(sig,"hex");
  if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return res.status(401).json({error:"PAYMENT_SIGNATURE_INVALID"});
  const p=z.object({tenantId:z.string().uuid(),refundIntentId:z.string().uuid(),providerCode:z.string().min(2).max(60),providerEventId:z.string().min(4).max(160),providerReference:z.string().min(4).max(160)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const {tenantId,...data}=p.data;
  return res.json({data:await confirmRefundFromAdapter(tenantId,{...data,payloadHash:createHash("sha256").update(raw).digest("hex")})});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/refunds/payment-adapter/fail",async(req,res,next)=>{
 try{
  if(!env.PAYMENT_ADAPTER_SECRET)return res.status(503).json({error:"PAYMENT_ADAPTER_NOT_CONFIGURED"});
  const raw=req.rawBody;const sig=String(req.header("x-payment-signature")??"").toLowerCase();
  if(!raw||!/^[a-f0-9]{64}$/.test(sig))return res.status(401).json({error:"PAYMENT_SIGNATURE_REQUIRED"});
  const expected=createHmac("sha256",env.PAYMENT_ADAPTER_SECRET).update(raw).digest(),supplied=Buffer.from(sig,"hex");
  if(supplied.length!==expected.length||!timingSafeEqual(expected,supplied))return res.status(401).json({error:"PAYMENT_SIGNATURE_INVALID"});
  const p=z.object({tenantId:z.string().uuid(),refundIntentId:z.string().uuid(),providerCode:z.string().min(2).max(60),providerEventId:z.string().min(4).max(160),providerReference:z.string().min(4).max(160),failureReason:z.string().min(3).max(500)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const {tenantId,...data}=p.data;
  return res.json({data:await failRefundFromAdapter(tenantId,{...data,payloadHash:createHash("sha256").update(raw).digest("hex")})});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/late-capture-refunds/:obligationId/retry",requireRecentMfa,
 requireTenantPermission("billing.late_capture_refund.retry"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.obligationId);
  const p=z.object({idempotencyKey:z.string().regex(/^[A-Za-z0-9._:-]{12,80}$/),reason:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  const data=await retryLateCaptureRefund(req.tenant!.tenantId,req.auth!.userId,id.data,p.data);
  return res.status(data.replayed?200:202).json({data});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/late-capture-refunds/payment-adapter/:outcome",async(req,res,next)=>{
 try{
  if(!["confirm","fail"].includes(req.params.outcome))return res.status(404).json({error:"CALLBACK_OUTCOME_NOT_FOUND"});
  if(!env.PAYMENT_ADAPTER_SECRET)return res.status(503).json({error:"PAYMENT_ADAPTER_NOT_CONFIGURED"});
  const raw=req.rawBody;const sig=String(req.header("x-payment-signature")??"").toLowerCase();
  if(!raw||!/^[a-f0-9]{64}$/.test(sig))return res.status(401).json({error:"PAYMENT_SIGNATURE_REQUIRED"});
  const expected=createHmac("sha256",env.PAYMENT_ADAPTER_SECRET).update(raw).digest(),supplied=Buffer.from(sig,"hex");
  if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return res.status(401).json({error:"PAYMENT_SIGNATURE_INVALID"});
  const outcome=req.params.outcome==="confirm"?"confirmed":"failed";
  const callbackSchema=z.object({tenantId:z.string().uuid(),obligationId:z.string().uuid(),providerCode:z.string().min(2).max(60),
   providerEventId:z.string().min(4).max(160),providerReference:z.string().min(4).max(180),amountMinor:z.string().regex(/^[1-9]\d{0,13}$/),
   currencyCode:z.string().regex(/^[A-Za-z]{3}$/)});
  const schema=outcome==="failed"?callbackSchema.extend({failureReason:z.string().trim().min(3).max(500)}).strict():callbackSchema.strict();
  const p=schema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const {tenantId,...data}=p.data;
  const result=await applyLateCaptureRefundCallback(tenantId,{...data,payloadHash:createHash("sha256").update(raw).digest("hex")},outcome);
  return res.json({data:result});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/refunds/cash-fail",requireTenantPermission("billing.refund.confirm"),async(req,res,next)=>{
 try{
  const p=z.object({refundIntentId:z.string().uuid(),reason:z.string().min(5).max(500)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await failCashRefund(req.tenant!.tenantId,req.auth!.userId,p.data.refundIntentId,p.data.reason)});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/refunds/:refundIntentId/retry",requireRecentMfa,
 requireTenantPermission("billing.refund.retry"),async(req,res,next)=>{
 try{
  const p=z.object({idempotencyKey:z.string().regex(/^[A-Za-z0-9._:-]{12,110}$/),note:z.string().min(5).max(500)}).safeParse(req.body);
  if(!p.success||!z.string().uuid().safeParse(req.params.refundIntentId).success)
   return res.status(400).json({error:"VALIDATION_ERROR"});
  const data=await scheduleRefundRetry(req.tenant!.tenantId,req.auth!.userId,req.params.refundIntentId,p.data.idempotencyKey,p.data.note);
  return res.status(data.replayed?200:201).json({data});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/refund-retries/:jobId/requeue",requireRecentMfa,
 requireTenantPermission("billing.refund.retry"),async(req,res,next)=>{
 try{
  const p=z.object({note:z.string().min(5).max(500)}).safeParse(req.body);
  if(!p.success||!z.string().uuid().safeParse(req.params.jobId).success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await requeueRefundRetryJob(req.tenant!.tenantId,req.auth!.userId,req.params.jobId,p.data.note)});
 }catch(e){return next(e);}
});


billingAdvancedRouter.post("/billing/refund-retries/:jobId/reconcile",requireRecentMfa,
 requireTenantPermission("billing.refund.retry"),async(req,res,next)=>{
 try{
  const p=z.object({note:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);
  if(!p.success||!z.string().uuid().safeParse(req.params.jobId).success)
   return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await reconcileRefundRetryJob(req.tenant!.tenantId,req.auth!.userId,req.params.jobId,p.data.note)});
 }catch(e){return next(e);}
});

billingAdvancedRouter.get("/billing/refund-retries/:jobId/events",requireTenantPermission("billing.refund.retry"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.jobId);
  const query=z.object({limit:z.coerce.number().int().min(1).max(200).default(100)}).safeParse(req.query);
  if(!id.success||!query.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await listRefundRetryJobEvents(req.tenant!.tenantId,req.params.jobId,query.data.limit)});
 }catch(e){return next(e);}
});

billingAdvancedRouter.get("/billing/refund-retries",requireTenantPermission("billing.refund.retry"),async(req,res,next)=>{
 try{
  const status=typeof req.query.status==="string"?req.query.status:undefined;
  if(status&&!["scheduled","ready","dispatching","submitted","dispatch_failed","outcome_unknown","cancelled"].includes(status))return res.status(400).json({error:"INVALID_STATUS"});
  return res.json({data:await listRefundRetryJobs(req.tenant!.tenantId,status)});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/refund-disputes",requireRecentMfa,
 requireTenantPermission("billing.refund.dispute.manage"),async(req,res,next)=>{
 try{
  const p=z.object({refundIntentId:z.string().uuid().nullable().optional(),providerCode:z.string().min(2).max(60),
   providerDisputeId:z.string().min(3).max(160),amountMinor:z.string().regex(/^\d{1,14}$/),
   currencyCode:z.string().regex(/^[A-Z]{3}$/),reasonCode:z.string().min(2).max(80),
   evidenceDueAt:z.string().datetime().nullable().optional(),note:z.string().min(5).max(500)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await createRefundDispute(req.tenant!.tenantId,req.auth!.userId,p.data);
  return res.status(data.replayed?200:201).json({data});
 }catch(e){return next(e);}
});

billingAdvancedRouter.get("/billing/refund-disputes",requireTenantPermission("billing.refund.dispute.manage"),async(req,res,next)=>{
 try{
  const status=typeof req.query.status==="string"?req.query.status:undefined;
  if(status&&!["open","evidence_submitted","won","lost","closed"].includes(status))return res.status(400).json({error:"INVALID_STATUS"});
  return res.json({data:await listRefundDisputes(req.tenant!.tenantId,status)});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/refund-disputes/:disputeId/transitions",requireRecentMfa,
 requireTenantPermission("billing.refund.dispute.manage"),async(req,res,next)=>{
 try{
  const p=z.object({status:z.enum(["open","evidence_submitted","won","lost","closed"]),
   note:z.string().min(5).max(500),evidenceReference:z.string().max(500).nullable().optional()}).safeParse(req.body);
  if(!p.success||!z.string().uuid().safeParse(req.params.disputeId).success)
   return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await transitionRefundDispute(req.tenant!.tenantId,req.auth!.userId,
   req.params.disputeId,p.data.status,p.data.note,p.data.evidenceReference)});
 }catch(e){return next(e);}
});


billingAdvancedRouter.post("/billing/refund-disputes/:disputeId/provider-sync",requireRecentMfa,
 requireTenantPermission("billing.refund.dispute.sync"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.disputeId);
  const p=z.object({providerEventId:z.string().trim().min(3).max(180),
   providerStatus:z.enum(["needs_response","under_review","won","lost","closed"]),
   occurredAt:z.string().datetime(),providerReference:z.string().trim().max(180).nullable().optional(),
   note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  const data=await syncRefundDisputeProviderSnapshot(req.tenant!.tenantId,req.auth!.userId,id.data,p.data);
  return res.status(data.replayed?200:202).json({data});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/refund-disputes/:disputeId/evidence/upload",requireRecentMfa,
 requireTenantPermission("billing.refund.dispute.evidence.upload"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.disputeId);
  const p=z.object({fileName:z.string().trim().min(1).max(120),contentType:z.enum(["application/pdf","image/jpeg","image/png"]),
   contentBase64:z.string().min(8).max(900_000),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  const data=await uploadRefundDisputeEvidence(req.tenant!.tenantId,req.auth!.userId,id.data,p.data);
  return res.status(data.replayed?200:201).json({data});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/refund-disputes/:disputeId/evidence/submit",requireRecentMfa,
 requireTenantPermission("billing.refund.dispute.evidence.submit"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.disputeId);
  const p=z.object({note:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  const data=await submitRefundDisputeEvidence(req.tenant!.tenantId,req.auth!.userId,id.data,p.data.note);
  return res.status(data.replayed?200:202).json({data});
 }catch(e){return next(e);}
});

billingAdvancedRouter.get("/billing/refund-disputes/evidence/submissions/reference-recovery-requests",
 requireTenantPermission("billing.refund.dispute.evidence.submission.read"),async(req,res,next)=>{
 try{return res.json({data:await listRefundDisputeEvidenceReferenceRecoveryRequests(req.tenant!.tenantId)});}catch(e){return next(e);}
});
billingAdvancedRouter.post("/billing/refund-disputes/:disputeId/evidence/submissions/:submissionId/reference-recovery-requests",requireRecentMfa,
 requireTenantPermission("billing.refund.dispute.evidence.submission.reconcile"),async(req,res,next)=>{
 try{const disputeId=z.string().uuid().safeParse(req.params.disputeId),submissionId=z.string().uuid().safeParse(req.params.submissionId);
 const p=z.object({providerSubmissionId:z.string().trim().min(1).max(180),evidenceReference:z.string().trim().url().max(1000),note:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);
 if(!disputeId.success||!submissionId.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 return res.status(202).json({data:await createRefundDisputeEvidenceReferenceRecoveryRequest(req.tenant!.tenantId,req.auth!.userId,disputeId.data,submissionId.data,p.data)});
 }catch(e){return next(e);}
});
billingAdvancedRouter.post("/billing/refund-disputes/evidence/submissions/reference-recovery-requests/:requestId/review",requireRecentMfa,
 requireTenantPermission("billing.refund.dispute.evidence.submission.reconcile"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.requestId),p=z.object({decision:z.enum(["approved","rejected"]),note:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);
 if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 return res.json({data:await reviewRefundDisputeEvidenceReferenceRecoveryRequest(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
billingAdvancedRouter.get("/billing/refund-disputes/evidence/submissions/reconciliation-queue",
 requireTenantPermission("billing.refund.dispute.evidence.submission.read"),async(req,res,next)=>{
 try{const limit=z.coerce.number().int().min(1).max(25).optional().parse(req.query.limit)??25;
 return res.json({data:await listStaleRefundDisputeEvidenceSubmissions(req.tenant!.tenantId,undefined,limit)});}
 catch(e){return next(e);}
});
billingAdvancedRouter.post("/billing/refund-disputes/evidence/submissions/reconcile-stale",requireRecentMfa,
 requireTenantPermission("billing.refund.dispute.evidence.submission.reconcile"),async(req,res,next)=>{
 try{
  const p=z.object({note:z.string().trim().min(8).max(500),limit:z.number().int().min(1).max(25).default(10)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const due=await listStaleRefundDisputeEvidenceSubmissions(req.tenant!.tenantId,undefined,p.data.limit);
  const items=[];
  for(const submission of due){
   try{const result=await reconcileRefundDisputeEvidenceSubmission(req.tenant!.tenantId,req.auth!.userId,submission.disputeId,submission.id,p.data.note);items.push({submissionId:submission.id,disputeId:submission.disputeId,result});}
   catch(error){items.push({submissionId:submission.id,disputeId:submission.disputeId,error:error instanceof Error?error.message:"RECONCILIATION_FAILED"});}
  }
  return res.json({data:{selected:due.length,completed:items.filter(x=>x.result).length,failed:items.filter(x=>x.error).length,items}});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/refund-disputes/:disputeId/evidence/submissions/:submissionId/retry",requireRecentMfa,
 requireTenantPermission("billing.refund.dispute.evidence.submit"),async(req,res,next)=>{
 try{
  const disputeId=z.string().uuid().safeParse(req.params.disputeId);
  const submissionId=z.string().uuid().safeParse(req.params.submissionId);
  const p=z.object({note:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);
  if(!disputeId.success||!submissionId.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const data=await submitRefundDisputeEvidence(req.tenant!.tenantId,req.auth!.userId,disputeId.data,p.data.note,submissionId.data);
  return res.status(data.replayed?200:202).json({data});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/refund-disputes/:disputeId/evidence/submissions/reconcile-stale",requireRecentMfa,
 requireTenantPermission("billing.refund.dispute.evidence.submission.reconcile"),async(req,res,next)=>{
 try{
  const disputeId=z.string().uuid().safeParse(req.params.disputeId);
  const p=z.object({note:z.string().trim().min(8).max(500),limit:z.number().int().min(1).max(25).default(10)}).strict().safeParse(req.body);
  if(!disputeId.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  const due=await listStaleRefundDisputeEvidenceSubmissions(req.tenant!.tenantId,disputeId.data,p.data.limit);
  const items=[];
  for(const submission of due){
   try{const result=await reconcileRefundDisputeEvidenceSubmission(req.tenant!.tenantId,req.auth!.userId,disputeId.data,submission.id,p.data.note);items.push({submissionId:submission.id,result});}
   catch(error){items.push({submissionId:submission.id,error:error instanceof Error?error.message:"RECONCILIATION_FAILED"});}
  }
  return res.json({data:{selected:due.length,completed:items.filter(x=>x.result).length,failed:items.filter(x=>x.error).length,items}});
 }catch(e){return next(e);}
});
billingAdvancedRouter.post("/billing/refund-disputes/:disputeId/evidence/submissions/:submissionId/reconcile",requireRecentMfa,
 requireTenantPermission("billing.refund.dispute.evidence.submission.reconcile"),async(req,res,next)=>{
 try{
  const disputeId=z.string().uuid().safeParse(req.params.disputeId);
  const submissionId=z.string().uuid().safeParse(req.params.submissionId);
  const p=z.object({note:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);
  if(!disputeId.success||!submissionId.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const data=await reconcileRefundDisputeEvidenceSubmission(req.tenant!.tenantId,req.auth!.userId,
    disputeId.data,submissionId.data,p.data.note);
  return res.json({data});
 }catch(e){return next(e);}
});

billingAdvancedRouter.get("/billing/refund-disputes/:disputeId/evidence/submissions",
 requireTenantPermission("billing.refund.dispute.evidence.submission.read"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.disputeId);
  if(!id.success)return res.status(400).json({error:"INVALID_DISPUTE_ID"});
  return res.json({data:await listRefundDisputeEvidenceSubmissions(req.tenant!.tenantId,id.data)});
 }catch(e){return next(e);}
});

billingAdvancedRouter.get("/billing/refund-disputes/:disputeId/evidence/submissions/:submissionId/events",
 requireTenantPermission("billing.refund.dispute.evidence.submission.read"),async(req,res,next)=>{
 try{
  const disputeId=z.string().uuid().safeParse(req.params.disputeId);
  const submissionId=z.string().uuid().safeParse(req.params.submissionId);
  const limit=z.coerce.number().int().min(1).max(100).optional().parse(req.query.limit) ?? 50;
  const offset=z.coerce.number().int().min(0).max(10000).optional().parse(req.query.offset) ?? 0;
  if(!disputeId.success||!submissionId.success)return res.status(400).json({error:"INVALID_EVIDENCE_SUBMISSION_ID"});
  return res.json({data:await listRefundDisputeEvidenceSubmissionEvents(req.tenant!.tenantId,disputeId.data,submissionId.data,limit,offset)});
 }catch(e){return next(e);}
});

billingAdvancedRouter.get("/billing/refund-disputes/:disputeId/evidence/files",
 requireTenantPermission("billing.refund.dispute.evidence.submission.read"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.disputeId);
  if(!id.success)return res.status(400).json({error:"INVALID_DISPUTE_ID"});
  return res.json({data:await listRefundDisputeEvidenceFiles(req.tenant!.tenantId,id.data)});
 }catch(e){return next(e);}
});

billingAdvancedRouter.get("/billing/refund-disputes/:disputeId/evidence/files/:evidenceId/download",
 requireTenantPermission("billing.refund.dispute.evidence.submission.read"),async(req,res,next)=>{
 try{
  const disputeId=z.string().uuid().safeParse(req.params.disputeId);
  const evidenceId=z.string().uuid().safeParse(req.params.evidenceId);
  if(!disputeId.success||!evidenceId.success)return res.status(400).json({error:"INVALID_EVIDENCE_ID"});
  return res.json({data:await getRefundDisputeEvidenceDownloadUrl(req.tenant!.tenantId,disputeId.data,evidenceId.data)});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/refund-disputes/:disputeId/evidence",requireRecentMfa,
 requireTenantPermission("billing.refund.dispute.evidence"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.disputeId);
  const p=z.object({evidenceReference:z.string().trim().min(3).max(500),
   note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.status(201).json({data:await appendRefundDisputeEvidence(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});


billingAdvancedRouter.get("/billing/refund-dispute-deadline-alerts",requireTenantPermission("billing.refund.dispute.deadline.read"),async(req,res,next)=>{
 try{
  const status=z.enum(["open","acknowledged"]).optional().parse(req.query.status);
  return res.json({data:await listRefundDisputeDeadlineAlerts(req.tenant!.tenantId,status)});
 }catch(e){return next(e);}
});

billingAdvancedRouter.post("/billing/refund-dispute-deadline-alerts/:alertId/acknowledge",requireRecentMfa,
 requireTenantPermission("billing.refund.dispute.deadline.acknowledge"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.alertId);
  const p=z.object({note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const data=await acknowledgeRefundDisputeDeadlineAlert(req.tenant!.tenantId,req.auth!.userId,id.data,p.data.note);
  return res.status(data.replayed?200:201).json({data});
 }catch(e){return next(e);}
});

billingAdvancedRouter.get("/billing/refund-disputes/:disputeId/events",
 requireTenantPermission("billing.refund.dispute.manage"),async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.disputeId);
  if(!id.success)return res.status(400).json({error:"INVALID_DISPUTE_ID"});
  return res.json({data:await listRefundDisputeEvents(req.tenant!.tenantId,id.data)});
 }catch(e){return next(e);}
});

billingAdvancedRouter.get("/billing/refund-disputes/evidence-retention",requireTenantPermission("billing.refund.dispute.evidence.retention.manage"),async(req,res,next)=>{
 try{return res.json({data:await getRefundDisputeEvidenceRetention(req.tenant!.tenantId)});}catch(e){return next(e);}
});
billingAdvancedRouter.put("/billing/refund-disputes/evidence-retention/policy",requireRecentMfa,requireTenantPermission("billing.refund.dispute.evidence.retention.manage"),async(req,res,next)=>{
 try{const p=z.object({retentionDays:z.number().int().min(30).max(3650),note:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await updateRefundDisputeEvidenceRetentionPolicy(req.tenant!.tenantId,req.auth!.userId,p.data)});}catch(e){return next(e);}
});
billingAdvancedRouter.post("/billing/refund-disputes/:disputeId/evidence/legal-hold",requireRecentMfa,requireTenantPermission("billing.refund.dispute.evidence.retention.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.disputeId),p=z.object({held:z.boolean(),note:z.string().trim().min(8).max(500)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await setRefundDisputeEvidenceLegalHold(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});}catch(e){return next(e);}
});
billingAdvancedRouter.post("/billing/refund-disputes/evidence-retention/process",requireRecentMfa,requireTenantPermission("billing.refund.dispute.evidence.retention.manage"),async(req,res,next)=>{
 try{const p=z.object({limit:z.number().int().min(1).max(100).default(25)}).strict().safeParse(req.body??{});if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await processRefundDisputeEvidenceRetention(req.tenant!.tenantId,p.data.limit)});}catch(e){return next(e);}
});

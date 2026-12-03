import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth/middleware.js";
declare global { namespace Express { interface Request { rawBody?: Buffer; } } }
import { requirePlatformPermission } from "./authorization.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { env } from "../config/env.js";
import { configurePlatformFinance, getPlatformFinanceConfiguration, upsertTenantBillingProfile, platformFinanceLedgerReport, platformGstr3bSummary, listPlatformSubscriptionInvoices, createPlatformEInvoiceSubmission, confirmPlatformEInvoiceSubmission, failPlatformEInvoiceSubmission } from "./finance-ledger-service.js";
import { getSubscriptionBillingPreferences, setSubscriptionBillingPreferences, runSubscriptionBillingAutomation, getPlatformSubscriptionBillingOperations } from "./subscription-billing-service.js";
import { createSubscriptionPaymentSession, getSubscriptionPaymentSessionStatus } from "./subscription-payment-session-service.js";
import { getTenantSubscriptionPaymentHistory, getTenantSubscriptionInvoiceDetail } from "./subscription-portal-service.js";
import { listPlatformEInvoiceOperations, requestPlatformEInvoiceCancellation } from "./platform-einvoice-service.js";
import {
 listPlans,savePlan,getSubscription,recordUsage,usageSummary,createSubscriptionInvoice,platformCommercializationOverview,createCreditNote,
 createPaymentAttempt,confirmSubscriptionPayment,failSubscriptionPayment,confirmSubscriptionRefund,createSubscriptionRefundAttempt,failSubscriptionRefund,verifyProviderSignature,addTenantDomain,
 verifyTenantDomain,setTenantFlag,tenantUsageLimits
} from "./commercialization-service.js";

export const subscriptionWebhookRouter=Router();
export const commercializationRouter=Router();
commercializationRouter.use(requireAuth);

commercializationRouter.get("/platform/tenants/:tenantId/usage",requirePlatformPermission("platform.tenants.read"),async(req,res,next)=>{
 try{
  const tenantId=z.string().uuid().safeParse(req.params.tenantId);
  const range=z.object({from:z.string().datetime().optional(),to:z.string().datetime().optional()}).safeParse(req.query);
  if(!tenantId.success||!range.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const to=range.data.to?new Date(range.data.to):new Date();
  const from=range.data.from?new Date(range.data.from):new Date(to.getTime()-30*86400000);
  if(!(from<to)||to.getTime()-from.getTime()>366*86400000)return res.status(400).json({error:"INVALID_USAGE_PERIOD"});
  return res.json({data:{tenantId:tenantId.data,from:from.toISOString(),to:to.toISOString(),
   usage:await usageSummary(tenantId.data,from,to),limits:await tenantUsageLimits(tenantId.data)}});
 }catch(e){return next(e);}
});
commercializationRouter.get("/platform/finance/config",requirePlatformPermission("platform.finance.read"),async(_req,res,next)=>{
 try{return res.json({data:await getPlatformFinanceConfiguration()});}catch(e){return next(e);}
});
commercializationRouter.put("/platform/finance/config",requirePlatformPermission("platform.finance.manage"),async(req,res,next)=>{
 try{
  const p=z.object({legalName:z.string().min(2).max(200),gstin:z.string().length(15).nullable(),stateCode:z.string().regex(/^[0-9]{2}$/),
   registered:z.boolean(),currencyCode:z.string().regex(/^[A-Z]{3}$/),sacCode:z.string().regex(/^[0-9]{6,8}$/),
   taxRateBps:z.number().int().min(0).max(10000),effectiveFrom:z.string().datetime(),sourceReference:z.string().min(8).max(500)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await configurePlatformFinance({...p.data,effectiveFrom:new Date(p.data.effectiveFrom),actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
commercializationRouter.put("/platform/tenants/:tenantId/billing-profile",requirePlatformPermission("platform.finance.manage"),async(req,res,next)=>{
 try{
  const p=z.object({legalName:z.string().min(2).max(200),gstin:z.string().length(15).nullable(),stateCode:z.string().regex(/^[0-9]{2}$/),billingAddress:z.record(z.unknown()).default({})}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await upsertTenantBillingProfile({tenantId:req.params.tenantId,...p.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
commercializationRouter.get("/platform/finance/e-invoice-queue",requirePlatformPermission("platform.finance.manage"),async(_req,res,next)=>{
 try{return res.json({data:await listPlatformEInvoiceOperations()});}catch(e){return next(e);}
});
commercializationRouter.post("/platform/invoices/:invoiceId/e-invoice-cancellation",requirePlatformPermission("platform.finance.manage"),async(req,res,next)=>{
 try{
  const p=z.object({reason:z.string().trim().min(5).max(500),idempotencyKey:z.string().min(8).max(160)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(202).json({data:await requestPlatformEInvoiceCancellation({invoiceId:req.params.invoiceId,...p.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
commercializationRouter.post("/platform/invoices/:invoiceId/e-invoice-submissions",requirePlatformPermission("platform.finance.manage"),async(req,res,next)=>{
 try{
  const p=z.object({providerCode:z.string().min(2).max(60)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.status(202).json({data:await createPlatformEInvoiceSubmission({invoiceId:req.params.invoiceId,providerCode:p.data.providerCode,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
commercializationRouter.get("/platform/finance/invoices",requirePlatformPermission("platform.finance.read"),async(req,res,next)=>{
 try{
  const p=z.object({tenantId:z.string().uuid().optional()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await listPlatformSubscriptionInvoices(p.data.tenantId)});
 }catch(e){return next(e);}
});
commercializationRouter.get("/platform/finance/gstr3b",requirePlatformPermission("platform.finance.read"),async(req,res,next)=>{
 try{
  const p=z.object({from:z.string().datetime(),to:z.string().datetime()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await platformGstr3bSummary(new Date(p.data.from),new Date(p.data.to))});
 }catch(e){return next(e);}
});
commercializationRouter.get("/platform/finance/ledger",requirePlatformPermission("platform.finance.read"),async(req,res,next)=>{
 try{
  const p=z.object({from:z.string().datetime(),to:z.string().datetime()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await platformFinanceLedgerReport(new Date(p.data.from),new Date(p.data.to))});
 }catch(e){return next(e);}
});
commercializationRouter.get("/platform/plans",requirePlatformPermission("platform.plans.read"),async(_req,res,next)=>{
 try{return res.json({data:await listPlans()});}catch(e){return next(e);}
});
commercializationRouter.put("/platform/plans/:code",requirePlatformPermission("platform.plans.manage"),async(req,res,next)=>{
 try{
  const p=z.object({name:z.string().min(2).max(120),description:z.string().max(2000).nullable().optional(),
   interval:z.enum(["monthly","yearly"]),currencyCode:z.string().regex(/^[A-Z]{3}$/),priceMinor:z.string().regex(/^\d{1,14}$/),
   active:z.boolean(),entitlements:z.record(z.object({enabled:z.boolean(),limit:z.number().int().nonnegative().nullable()}))}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await savePlan({code:req.params.code,...p.data})});
 }catch(e){return next(e);}
});
commercializationRouter.post("/platform/tenants/:tenantId/invoices",requirePlatformPermission("platform.subscriptions.manage"),async(req,res,next)=>{
 try{
  const p=z.object({from:z.string().datetime(),to:z.string().datetime(),taxMinor:z.string().regex(/^\d{1,14}$/).optional(),dueAt:z.string().datetime().nullable().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createSubscriptionInvoice({tenantId:req.params.tenantId,actorUserId:req.auth!.userId,from:new Date(p.data.from),to:new Date(p.data.to),taxMinor:p.data.taxMinor,dueAt:p.data.dueAt?new Date(p.data.dueAt):null})});
 }catch(e){return next(e);}
});

subscriptionWebhookRouter.post("/platform/subscription-payments/confirm",async(req,res,next)=>{
 try{
  if(!env.PAYMENT_ADAPTER_SECRET)return res.status(503).json({error:"PAYMENT_ADAPTER_NOT_CONFIGURED"});
  const valid=await verifyProviderSignature(req.rawBody,String(req.header("x-payment-signature")??""),env.PAYMENT_ADAPTER_SECRET);
  if(!valid)return res.status(401).json({error:"PAYMENT_SIGNATURE_INVALID"});
  const p=z.object({providerCode:z.string().min(2).max(60),eventId:z.string().min(4).max(180),attemptId:z.string().uuid(),providerReference:z.string().min(3).max(180),amountMinor:z.string().regex(/^\d{1,14}$/),currencyCode:z.string().regex(/^[A-Z]{3}$/)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const {createHash}=await import("node:crypto");
  return res.json({data:await confirmSubscriptionPayment({...p.data,payloadHash:createHash("sha256").update(req.rawBody!).digest("hex")})});
 }catch(e){return next(e);}
});

subscriptionWebhookRouter.post("/platform/subscription-payments/fail",async(req,res,next)=>{
 try{
  if(!env.PAYMENT_ADAPTER_SECRET)return res.status(503).json({error:"PAYMENT_ADAPTER_NOT_CONFIGURED"});
  const valid=await verifyProviderSignature(req.rawBody,String(req.header("x-payment-signature")??""),env.PAYMENT_ADAPTER_SECRET);
  if(!valid)return res.status(401).json({error:"PAYMENT_SIGNATURE_INVALID"});
  const p=z.object({providerCode:z.string().min(2).max(60),eventId:z.string().min(4).max(180),attemptId:z.string().uuid(),amountMinor:z.string().regex(/^\\d{1,14}$/),currencyCode:z.string().regex(/^[A-Z]{3}$/),failureCode:z.string().regex(/^[A-Z][A-Z0-9_]{2,79}$/)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const {createHash}=await import("node:crypto");
  return res.json({data:await failSubscriptionPayment({...p.data,payloadHash:createHash("sha256").update(req.rawBody!).digest("hex")})});
 }catch(e){return next(e);}
});
commercializationRouter.post("/platform/credit-notes/:creditNoteId/refund-attempts",requirePlatformPermission("platform.subscriptions.manage"),async(req,res,next)=>{
 try{
  const p=z.object({providerCode:z.string().min(2).max(60),amountMinor:z.string().regex(/^\d{1,14}$/),idempotencyKey:z.string().min(8).max(160)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createSubscriptionRefundAttempt({creditNoteId:req.params.creditNoteId,...p.data})});
 }catch(e){return next(e);}
});
subscriptionWebhookRouter.post("/platform/subscription-refunds/fail",async(req,res,next)=>{
 try{
  if(!env.PAYMENT_ADAPTER_SECRET)return res.status(503).json({error:"PAYMENT_ADAPTER_NOT_CONFIGURED"});
  const valid=await verifyProviderSignature(req.rawBody,String(req.header("x-payment-signature")??""),env.PAYMENT_ADAPTER_SECRET);
  if(!valid)return res.status(401).json({error:"PAYMENT_SIGNATURE_INVALID"});
  const p=z.object({providerCode:z.string().min(2).max(60),eventId:z.string().min(4).max(180),
   refundAttemptId:z.string().uuid(),amountMinor:z.string().min(1).max(14).refine(v=>/^[0-9]+$/.test(v)),
   currencyCode:z.string().regex(/^[A-Z]{3}$/),failureCode:z.string().regex(/^[A-Z][A-Z0-9_]{2,79}$/)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const {createHash}=await import("node:crypto");
  return res.json({data:await failSubscriptionRefund({...p.data,payloadHash:createHash("sha256").update(req.rawBody!).digest("hex")})});
 }catch(e){return next(e);}
});
subscriptionWebhookRouter.post("/platform/subscription-einvoices/confirm",async(req,res,next)=>{
 try{
  if(!env.PAYMENT_ADAPTER_SECRET)return res.status(503).json({error:"PLATFORM_ADAPTER_SECRET_NOT_CONFIGURED"});
  const valid=await verifyProviderSignature(req.rawBody,String(req.header("x-payment-signature")??""),env.PAYMENT_ADAPTER_SECRET);
  if(!valid)return res.status(401).json({error:"ADAPTER_SIGNATURE_INVALID"});
  const p=z.object({providerCode:z.string().min(2).max(60),eventId:z.string().min(4).max(180),invoiceId:z.string().uuid(),
   irn:z.string().regex(/^[a-fA-F0-9]{64}$/),acknowledgementNumber:z.string().min(1).max(40),
   acknowledgementDate:z.string().datetime(),signedInvoice:z.record(z.unknown()),signedQr:z.string().min(20)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const {createHash}=await import("node:crypto");
  return res.json({data:await confirmPlatformEInvoiceSubmission({...p.data,acknowledgementDate:new Date(p.data.acknowledgementDate),
   payloadHash:createHash("sha256").update(req.rawBody!).digest("hex")})});
 }catch(e){return next(e);}
});
subscriptionWebhookRouter.post("/platform/subscription-einvoices/fail",async(req,res,next)=>{
 try{
  if(!env.PAYMENT_ADAPTER_SECRET)return res.status(503).json({error:"PLATFORM_ADAPTER_SECRET_NOT_CONFIGURED"});
  const valid=await verifyProviderSignature(req.rawBody,String(req.header("x-payment-signature")??""),env.PAYMENT_ADAPTER_SECRET);
  if(!valid)return res.status(401).json({error:"ADAPTER_SIGNATURE_INVALID"});
  const p=z.object({providerCode:z.string().min(2).max(60),eventId:z.string().min(4).max(180),invoiceId:z.string().uuid(),errorCode:z.string().min(2).max(120)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const {createHash}=await import("node:crypto");
  return res.json({data:await failPlatformEInvoiceSubmission({...p.data,payloadHash:createHash("sha256").update(req.rawBody!).digest("hex")})});
 }catch(e){return next(e);}
});
subscriptionWebhookRouter.post("/platform/subscription-refunds/confirm",async(req,res,next)=>{
 try{
  if(!env.PAYMENT_ADAPTER_SECRET)return res.status(503).json({error:"PAYMENT_ADAPTER_NOT_CONFIGURED"});
  const valid=await verifyProviderSignature(req.rawBody,String(req.header("x-payment-signature")??""),env.PAYMENT_ADAPTER_SECRET);
  if(!valid)return res.status(401).json({error:"PAYMENT_SIGNATURE_INVALID"});
  const p=z.object({providerCode:z.string().min(2).max(60),eventId:z.string().min(4).max(180),refundAttemptId:z.string().uuid(),providerReference:z.string().min(3).max(180),amountMinor:z.string().regex(/^\\d{1,14}$/),currencyCode:z.string().regex(/^[A-Z]{3}$/)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const {createHash}=await import("node:crypto");
  return res.json({data:await confirmSubscriptionRefund({...p.data,payloadHash:createHash("sha256").update(req.rawBody!).digest("hex")})});
 }catch(e){return next(e);}
});
commercializationRouter.get("/platform/commercialization/overview",requirePlatformPermission("platform.tenants.read"),async(_req,res,next)=>{
 try{return res.json({data:(await platformCommercializationOverview())[0]});}catch(e){return next(e);}
});
commercializationRouter.get("/platform/commercialization/billing-operations",requirePlatformPermission("platform.subscriptions.billing.read"),async(_req,res,next)=>{
 try{return res.json({data:await getPlatformSubscriptionBillingOperations()});}catch(e){return next(e);}
});
commercializationRouter.post("/platform/commercialization/run-lifecycle",requirePlatformPermission("platform.subscriptions.billing.manage"),async(req,res,next)=>{
 try{return res.json({data:await runSubscriptionBillingAutomation(req.auth!.userId)});}catch(e){return next(e);}
});
commercializationRouter.post("/platform/commercialization/run-billing-automation",requirePlatformPermission("platform.subscriptions.billing.manage"),async(req,res,next)=>{
 try{
  const p=z.object({batchSize:z.number().int().min(1).max(200).optional()}).safeParse(req.body??{});
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await runSubscriptionBillingAutomation(req.auth!.userId,p.data.batchSize??50)});
 }catch(e){return next(e);}
});
commercializationRouter.post("/platform/invoices/:invoiceId/credit-notes",requirePlatformPermission("platform.subscriptions.manage"),async(req,res,next)=>{
 try{
  const p=z.object({amountMinor:z.string().regex(/^\d{1,14}$/),reason:z.string().min(5).max(500),idempotencyKey:z.string().min(8).max(160)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.status(201).json({data:await createCreditNote({invoiceId:req.params.invoiceId,...p.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});

const tenantRouter=Router({mergeParams:true});
tenantRouter.use(requireAuth,resolveTenantContext);
tenantRouter.get("/subscription/portal",requireTenantPermission("subscription.read"),async(req,res,next)=>{
 try{
  const [subscription,limits,invoices,payments]=await Promise.all([
   getSubscription(req.tenant!.tenantId),tenantUsageLimits(req.tenant!.tenantId),
   listPlatformSubscriptionInvoices(req.tenant!.tenantId),getTenantSubscriptionPaymentHistory(req.tenant!.tenantId)
  ]);
  return res.json({data:{subscription,limits,invoices,payments,paymentConfig:{enabled:Boolean(env.PAYMENT_ADAPTER_SESSION_URL&&env.PAYMENT_ADAPTER_PROVIDER_CODE&&env.PAYMENT_ADAPTER_SECRET&&env.PAYMENT_ADAPTER_SUBSCRIPTION_RETURN_URL&&env.PAYMENT_ADAPTER_SUBSCRIPTION_CALLBACK_URL&&env.PAYMENT_ADAPTER_CHECKOUT_ORIGINS),providerCode:env.PAYMENT_ADAPTER_PROVIDER_CODE??null}}});
 }catch(e){return next(e);}
});
tenantRouter.get("/subscription/invoices/:invoiceId",requireTenantPermission("subscription.read"),async(req,res,next)=>{
 try{return res.json({data:await getTenantSubscriptionInvoiceDetail(req.tenant!.tenantId,req.params.invoiceId)});}
 catch(e){return next(e);}
});
tenantRouter.get("/subscription/invoices",requireTenantPermission("subscription.read"),async(req,res,next)=>{
 try{return res.json({data:await listPlatformSubscriptionInvoices(req.tenant!.tenantId)});}catch(e){return next(e);}
});
tenantRouter.get("/subscription",requireTenantPermission("subscription.read"),async(req,res,next)=>{
 try{return res.json({data:await getSubscription(req.tenant!.tenantId)});}catch(e){return next(e);}
});
tenantRouter.get("/subscription/billing-preferences",requireTenantPermission("subscription.read"),async(req,res,next)=>{
 try{return res.json({data:await getSubscriptionBillingPreferences(req.tenant!.tenantId)});}catch(e){return next(e);}
});
tenantRouter.put("/subscription/billing-preferences",requireTenantPermission("subscription.manage"),async(req,res,next)=>{
 try{
  const p=z.object({autoRenew:z.boolean(),renewalNoticeDays:z.number().int().min(1).max(30).default(7),gracePeriodDays:z.number().int().min(1).max(30).default(7)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await setSubscriptionBillingPreferences({tenantId:req.tenant!.tenantId,actorUserId:req.auth!.userId,...p.data})});
 }catch(e){return next(e);}
});
tenantRouter.get("/subscription/usage",requireTenantPermission("subscription.read"),async(req,res,next)=>{
 try{
  const p=z.object({from:z.string().datetime(),to:z.string().datetime()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:{usage:await usageSummary(req.tenant!.tenantId,new Date(p.data.from),new Date(p.data.to)),limits:await tenantUsageLimits(req.tenant!.tenantId)}});
 }catch(e){return next(e);}
});
tenantRouter.post("/subscription/usage-events",requireTenantPermission("subscription.usage.write"),async(req,res,next)=>{
 try{
  const p=z.object({metric:z.string().min(2).max(100),quantity:z.number().int().positive(),idempotencyKey:z.string().min(8).max(160),metadata:z.record(z.unknown()).optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(202).json({data:await recordUsage({tenantId:req.tenant!.tenantId,...p.data})});
 }catch(e){return next(e);}
});
tenantRouter.post("/subscription/payment-attempts/:attemptId/session",requireTenantPermission("subscription.payment.manage"),async(req,res,next)=>{
 try{
  if(!env.PAYMENT_ADAPTER_SESSION_URL||!env.PAYMENT_ADAPTER_PROVIDER_CODE||!env.PAYMENT_ADAPTER_SECRET||
   !env.PAYMENT_ADAPTER_SUBSCRIPTION_RETURN_URL||!env.PAYMENT_ADAPTER_SUBSCRIPTION_CALLBACK_URL||!env.PAYMENT_ADAPTER_CHECKOUT_ORIGINS)
   return res.status(503).json({error:"SUBSCRIPTION_CHECKOUT_ADAPTER_NOT_CONFIGURED"});
  const data=await createSubscriptionPaymentSession(req.tenant!.tenantId,req.params.attemptId,{
   adapterUrl:env.PAYMENT_ADAPTER_SESSION_URL,providerCode:env.PAYMENT_ADAPTER_PROVIDER_CODE,secret:env.PAYMENT_ADAPTER_SECRET,
   returnUrl:env.PAYMENT_ADAPTER_SUBSCRIPTION_RETURN_URL,callbackUrl:env.PAYMENT_ADAPTER_SUBSCRIPTION_CALLBACK_URL,
   allowedCheckoutOrigins:env.PAYMENT_ADAPTER_CHECKOUT_ORIGINS.split(",").map(x=>x.trim()).filter(Boolean)
  });
  return res.status(data.replayed?200:201).json({data});
 }catch(e){return next(e);}
});
tenantRouter.get("/subscription/payment-attempts/:attemptId/session",requireTenantPermission("subscription.read"),async(req,res,next)=>{
 try{return res.json({data:await getSubscriptionPaymentSessionStatus(req.tenant!.tenantId,req.params.attemptId)});}
 catch(e){return next(e);}
});
tenantRouter.post("/subscription/payment-attempts",requireTenantPermission("subscription.payment.manage"),async(req,res,next)=>{
 try{
  const p=z.object({invoiceId:z.string().uuid(),providerCode:z.string().min(2).max(60),idempotencyKey:z.string().min(8).max(160)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.status(201).json({data:await createPaymentAttempt({tenantId:req.tenant!.tenantId,...p.data})});
 }catch(e){return next(e);}
});
tenantRouter.post("/domains",requireTenantPermission("storefront.settings.update"),async(req,res,next)=>{
 try{
  const p=z.object({domain:z.string().min(4).max(253)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.status(201).json({data:await addTenantDomain(req.tenant!.tenantId,p.data.domain)});
 }catch(e){return next(e);}
});
tenantRouter.post("/domains/:domainId/verify",requireTenantPermission("storefront.settings.update"),async(req,res,next)=>{
 try{
  const p=z.object({verificationToken:z.string().length(32)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await verifyTenantDomain(req.tenant!.tenantId,req.params.domainId,p.data.verificationToken)});
 }catch(e){return next(e);}
});
tenantRouter.put("/feature-flags/:flagCode",requireTenantPermission("subscription.manage"),async(req,res,next)=>{
 try{
  const p=z.object({enabled:z.boolean()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  if(req.params.flagCode==="ai_features"&&p.data.enabled)return res.status(403).json({error:"AI_FEATURES_DISABLED_BY_DEFAULT"});
  return res.json({data:await setTenantFlag(req.tenant!.tenantId,req.params.flagCode,p.data.enabled)});
 }catch(e){return next(e);}
});
commercializationRouter.use("/tenant/:tenantSlug",tenantRouter);

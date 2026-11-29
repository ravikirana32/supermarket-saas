import { Router } from "express";
import { createHmac,timingSafeEqual,createHash } from "node:crypto";
import { z } from "zod";
import { requireAuth, requireRecentMfa } from "../auth/middleware.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { approvePromotion } from "../pricing/gr03-service.js";
import { resolvePosTerminal } from "../pos/middleware.js";
import { env } from "../config/env.js";
import { createCheckout,quoteCheckout,getReceipt,confirmPaymentFromAdapter,createPromotion,activatePromotion,cancelPendingBill,listPaymentReconciliationCases,resolvePaymentReconciliationCase,listPendingPaymentRecoveryCases,resolvePendingPaymentRecoveryCase,resumePendingPaymentRecoveryCase,listPaymentReconciliationCaseEvents,listLateCaptureRecoveryObligations } from "./service.js";
import { holdSale,listHeldSales,resumeHeldSale,voidHeldSale,listBillHistory,searchPosCustomers } from "./held-sales-service.js";
import { getPosCustomerLoyalty } from "../loyalty/service.js";

declare global { namespace Express { interface Request { rawBody?:Buffer; } } }
export const billingRouter=Router();

billingRouter.post("/billing/payment-adapter/confirm",async(req,res,next)=>{
 try{
  if(!env.PAYMENT_ADAPTER_SECRET)return res.status(503).json({error:"PAYMENT_ADAPTER_NOT_CONFIGURED"});
  const signature=String(req.header("x-payment-signature")??"").toLowerCase();
  const raw=req.rawBody;
  if(!raw||!/^[a-f0-9]{64}$/.test(signature))return res.status(401).json({error:"PAYMENT_SIGNATURE_REQUIRED"});
  const expected=createHmac("sha256",env.PAYMENT_ADAPTER_SECRET).update(raw).digest();
  const supplied=Buffer.from(signature,"hex");
  if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))
   return res.status(401).json({error:"PAYMENT_SIGNATURE_INVALID"});
  const parsed=z.object({tenantId:z.string().uuid(),tenderId:z.string().uuid(),
   providerCode:z.string().trim().min(2).max(60),providerEventId:z.string().trim().min(4).max(160),
   providerReference:z.string().trim().min(4).max(160),amountMinor:z.string().regex(/^\d{1,14}$/),
   currencyCode:z.string().length(3)}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  const result=await confirmPaymentFromAdapter(parsed.data.tenantId,{...parsed.data,payloadHash:createHash("sha256").update(raw).digest("hex")});
  return res.json({data:result});
 }catch(e){return next(e);}
});

billingRouter.use("/billing",requireAuth,resolveTenantContext);

// Held sales are server-persisted, tenant/store/terminal-bound cart snapshots. They never reserve stock or post a bill.
billingRouter.post("/billing/held-sales",resolvePosTerminal,requireTenantPermission("pos.terminal.use"),requireTenantPermission("billing.checkout.create"),async(req,res,next)=>{
 try{
  const p=z.object({idempotencyKey:z.string().min(12).max(120),cart:z.object({warehouseId:z.string().uuid(),stockLocationId:z.string().uuid(),customerReference:z.string().max(120).nullable().optional(),promotionCode:z.string().max(60).nullable().optional(),lines:z.array(z.object({variantId:z.string().uuid(),quantity:z.string(),name:z.string().max(240).optional(),sku:z.string().max(100).optional()})).min(1).max(100)})}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await holdSale(req.tenant!.tenantId,req.posTerminal!.storeId,req.posTerminal!.id,req.auth!.userId,p.data);
  return res.status(data.replayed?200:201).json({data});
 }catch(e){return next(e);}
});
billingRouter.get("/billing/held-sales",resolvePosTerminal,requireTenantPermission("pos.terminal.use"),requireTenantPermission("billing.bill.read"),async(req,res,next)=>{
 try{return res.json({data:await listHeldSales(req.tenant!.tenantId,req.posTerminal!.storeId)});}catch(e){return next(e);}
});
billingRouter.post("/billing/held-sales/:heldSaleId/resume",resolvePosTerminal,requireTenantPermission("pos.terminal.use"),requireTenantPermission("billing.checkout.create"),async(req,res,next)=>{
 try{return res.json({data:await resumeHeldSale(req.tenant!.tenantId,req.posTerminal!.storeId,req.params.heldSaleId)});}catch(e){return next(e);}
});
billingRouter.post("/billing/held-sales/:heldSaleId/void",resolvePosTerminal,requireTenantPermission("pos.terminal.use"),requireTenantPermission("billing.checkout.create"),async(req,res,next)=>{
 try{return res.json({data:await voidHeldSale(req.tenant!.tenantId,req.posTerminal!.storeId,req.params.heldSaleId)});}catch(e){return next(e);}
});
billingRouter.get("/billing/history",resolvePosTerminal,requireTenantPermission("pos.terminal.use"),requireTenantPermission("billing.bill.read"),async(req,res,next)=>{
 try{const limit=z.coerce.number().int().min(1).max(100).default(50).parse(req.query.limit);return res.json({data:await listBillHistory(req.tenant!.tenantId,req.posTerminal!.storeId,limit)});}catch(e){return next(e);}
});
billingRouter.get("/billing/customers/search",resolvePosTerminal,requireTenantPermission("pos.terminal.use"),requireTenantPermission("billing.bill.read"),async(req,res,next)=>{
 try{const p=z.object({q:z.string().trim().max(120).default(""),limit:z.coerce.number().int().min(1).max(50).default(20)}).parse(req.query);return res.json({data:await searchPosCustomers(req.tenant!.tenantId,p.q,p.limit)});}catch(e){return next(e);}
});

billingRouter.get("/billing/customers/:customerId/loyalty",resolvePosTerminal,
 requireTenantPermission("pos.terminal.use"),requireTenantPermission("billing.bill.read"),async(req,res,next)=>{
 try{const p=z.object({points:z.string().regex(/^[1-9][0-9]{0,11}$/).optional()}).safeParse(req.query);
  const customerId=z.string().uuid().safeParse(req.params.customerId);
  if(!p.success||!customerId.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await getPosCustomerLoyalty(req.tenant!.tenantId,req.posTerminal!.storeId,customerId.data,p.data.points)});
 }catch(e){return next(e);}
});
billingRouter.post("/billing/promotions",requireTenantPermission("billing.promotion.manage"),async(req,res,next)=>{
 try{
  const parsed=z.object({code:z.string().trim().min(2).max(60),name:z.string().trim().min(2).max(120),
   discountType:z.enum(["percent","fixed"]),discountValue:z.string().regex(/^\d{1,14}$/),
   maxDiscountMinor:z.string().regex(/^\d{1,14}$/).nullable().optional(),
   minSubtotalMinor:z.string().regex(/^\d{1,14}$/),channel:z.enum(["pos","ecommerce","marketplace","all"]),
   validFrom:z.string().datetime(),validTo:z.string().datetime().nullable().optional(),
   usageLimit:z.number().int().positive().nullable().optional(),maxPerCustomer:z.number().int().positive().nullable().optional(),couponCode:z.string().trim().min(2).max(60).nullable().optional(),stackingMode:z.enum(["exclusive","stackable"]).optional(),requiresApproval:z.boolean().optional(),productIds:z.array(z.string().uuid()).max(200).optional()
  }).refine(v=>v.discountType!=="percent"||BigInt(v.discountValue)<=10000n,{message:"Percent discount must be <= 10000 basis points"})
   .refine(v=>BigInt(v.discountValue)>0n,{message:"Discount value must be positive"})
   .refine(v=>!v.validTo||new Date(v.validTo)>new Date(v.validFrom),{message:"Promotion end must be after start"}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  return res.status(201).json({data:await createPromotion(req.tenant!.tenantId,parsed.data)});
 }catch(e){return next(e);}
});
billingRouter.post("/billing/promotions/:promotionId/approve",requireRecentMfa,requireTenantPermission("billing.promotion.manage"),async(req,res,next)=>{try{return res.json({data:await approvePromotion(req.tenant!.tenantId,req.params.promotionId,req.auth!.userId)});}catch(e){return next(e);}});
billingRouter.post("/billing/promotions/:promotionId/activate",requireRecentMfa,requireTenantPermission("billing.promotion.manage"),async(req,res,next)=>{
 try{return res.json({data:await activatePromotion(req.tenant!.tenantId,req.params.promotionId)});}
 catch(e){return next(e);}
});
billingRouter.post("/billing/quote",resolvePosTerminal,requireTenantPermission("pos.terminal.use"),requireTenantPermission("billing.checkout.create"),async(req,res,next)=>{try{const p=z.object({lines:z.array(z.object({variantId:z.string().uuid(),quantity:z.string().regex(/^\d{1,9}(\.\d{1,3})?$/)})).min(1).max(100),promotionCode:z.string().trim().max(60).nullable().optional(),promotionCodes:z.array(z.string().trim().min(2).max(60)).max(3).optional(),customerReference:z.string().max(120).nullable().optional(),loyaltyPointsToRedeem:z.string().regex(/^[1-9][0-9]{0,11}$/).nullable().optional()}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await quoteCheckout(req.tenant!.tenantId,{...p.data,storeId:req.posTerminal!.storeId})});}catch(e){return next(e);}});
billingRouter.post("/billing/checkout",resolvePosTerminal,
 requireTenantPermission("pos.terminal.use"),requireTenantPermission("billing.checkout.create"),async(req,res,next)=>{
 try{
  const parsed=z.object({warehouseId:z.string().uuid(),stockLocationId:z.string().uuid(),
   idempotencyKey:z.string().min(12).max(120),customerReference:z.string().max(120).nullable().optional(),
   promotionCode:z.string().trim().max(60).nullable().optional(),promotionCodes:z.array(z.string().trim().min(2).max(60)).max(3).optional(),
   loyaltyPointsToRedeem:z.string().regex(/^[1-9][0-9]{0,11}$/).nullable().optional(),
   lines:z.array(z.object({variantId:z.string().uuid(),quantity:z.string().regex(/^\d{1,9}(\.\d{1,3})?$/)})).min(1).max(100),
   tenders:z.array(z.object({method:z.enum(["cash","upi","card","external","store_credit"]),amountMinor:z.string().regex(/^\d{1,14}$/),
    providerCode:z.string().trim().min(2).max(60).nullable().optional(),storeCreditNoteId:z.string().uuid().nullable().optional(),
    idempotencyKey:z.string().min(8).max(120)})).min(1).max(5)
  }).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  const result=await createCheckout(req.tenant!.tenantId,req.auth!.userId,{
   ...parsed.data,storeId:req.posTerminal!.storeId,terminalId:req.posTerminal!.id,
   customerReference:parsed.data.customerReference??null,promotionCode:parsed.data.promotionCode??null,promotionCodes:parsed.data.promotionCodes??[],
   tenders:parsed.data.tenders.map(t=>({...t,providerCode:t.providerCode??null,storeCreditNoteId:t.storeCreditNoteId??null}))
  });
  return res.status(result.replayed?200:201).json({data:result});
 }catch(e){return next(e);}
});
billingRouter.post("/billing/bills/:billId/cancel",resolvePosTerminal,
 requireTenantPermission("pos.terminal.use"),requireTenantPermission("billing.checkout.create"),async(req,res,next)=>{
 try{return res.json({data:await cancelPendingBill(req.tenant!.tenantId,req.posTerminal!.storeId,req.params.billId,req.auth!.userId)});}
 catch(e){return next(e);}
});
billingRouter.get("/billing/bills/:billId/receipt",requireTenantPermission("billing.bill.read"),async(req,res,next)=>{
 try{return res.json({data:await getReceipt(req.tenant!.tenantId,req.params.billId)});}
 catch(e){return next(e);}
});


billingRouter.get("/billing/payment-reconciliation/events",requireTenantPermission("billing.payment.reconcile"),async(req,res,next)=>{
 try{
  const p=z.object({caseType:z.enum(["provider_capture","partial_payment_recovery"]).optional(),caseId:z.string().uuid().optional(),limit:z.coerce.number().int().min(1).max(250).optional()}).parse(req.query);
  return res.json({data:await listPaymentReconciliationCaseEvents(req.tenant!.tenantId,p)});
 }catch(e){return next(e);}
});

billingRouter.get("/billing/payment-capture-recovery-obligations",requireTenantPermission("billing.payment.reconcile"),async(req,res,next)=>{
 try{
  const limit=z.coerce.number().int().min(1).max(200).optional().parse(req.query.limit);
  return res.json({data:await listLateCaptureRecoveryObligations(req.tenant!.tenantId,{limit})});
 }catch(e){return next(e);}
});

billingRouter.get("/billing/payment-reconciliation",requireTenantPermission("billing.payment.reconcile"),async(req,res,next)=>{
 try{
  const status=z.enum(["open","resolved","rejected"]).optional().parse(req.query.status);
  const limit=z.coerce.number().int().min(1).max(200).optional().parse(req.query.limit);
  return res.json({data:await listPaymentReconciliationCases(req.tenant!.tenantId,{status,limit})});
 }catch(e){return next(e);}
});
billingRouter.post("/billing/payment-reconciliation/:caseId/resolve",requireRecentMfa,
 requireTenantPermission("billing.payment.reconcile"),async(req,res,next)=>{
 try{
  const p=z.object({outcome:z.enum(["resolved","rejected"]),note:z.string().trim().min(5).max(500),
   reference:z.string().trim().min(3).max(160).nullable().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await resolvePaymentReconciliationCase(req.tenant!.tenantId,req.auth!.userId,req.params.caseId,p.data)});
 }catch(e){return next(e);}
});


billingRouter.get("/billing/pending-payment-recovery",requireTenantPermission("billing.payment.reconcile"),async(req,res,next)=>{
 try{
  const status=z.enum(["open","resolved","rejected"]).optional().parse(req.query.status);
  const limit=z.coerce.number().int().min(1).max(200).optional().parse(req.query.limit);
  return res.json({data:await listPendingPaymentRecoveryCases(req.tenant!.tenantId,{status,limit})});
 }catch(e){return next(e);}
});
billingRouter.post("/billing/pending-payment-recovery/:caseId/resume",requireRecentMfa,
 requireTenantPermission("billing.payment.reconcile"),async(req,res,next)=>{
 try{
  const p=z.object({note:z.string().trim().min(5).max(500)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await resumePendingPaymentRecoveryCase(req.tenant!.tenantId,req.auth!.userId,req.params.caseId,p.data)});
 }catch(e){return next(e);}
});

billingRouter.post("/billing/pending-payment-recovery/:caseId/resolve",requireRecentMfa,
 requireTenantPermission("billing.payment.reconcile"),async(req,res,next)=>{
 try{
  const p=z.object({outcome:z.enum(["resolved","rejected"]),note:z.string().trim().min(5).max(500)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await resolvePendingPaymentRecoveryCase(req.tenant!.tenantId,req.auth!.userId,req.params.caseId,p.data)});
 }catch(e){return next(e);}
});

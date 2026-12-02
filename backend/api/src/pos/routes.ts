import { Router } from "express";
import { z } from "zod";
import { requireAuth, requireRecentMfa } from "../auth/middleware.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { resolveStoreContext } from "../stores/middleware.js";
import { requireStorePermission } from "../stores/authorization.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { quotePosPrice,registerTerminal,listTerminals,revokeTerminal,searchPosCatalogue,rotateTerminalSecret,updateTerminalPolicy,setTerminalStatus,reportTerminalLost,unlockTerminal } from "./service.js";
import { resolvePosTerminal } from "./middleware.js";

export const posRouter=Router();

posRouter.post("/pos/terminals/register",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("pos.terminal.manage"),async(req,res,next)=>{
 try{
  const p=z.object({terminalCode:z.string().trim().min(2).max(60).regex(/^[A-Za-z0-9._-]+$/),
   displayName:z.string().trim().min(2).max(120),deviceFingerprint:z.string().min(24).max(256),idleTimeoutMinutes:z.number().int().min(0).max(1440).default(30),requireOpenShift:z.boolean().default(false)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const data=await registerTerminal(req.tenant!.tenantId,{...p.data,storeId:req.store!.id,actorUserId:req.auth!.userId});
  return res.status(201).json({data});
 }catch(e){return next(e);}
});
posRouter.get("/pos/stores/:storeId/terminals",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("pos.terminal.manage"),async(req,res,next)=>{
 try{return res.json({data:await listTerminals(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}
});
posRouter.post("/pos/stores/:storeId/terminals/:terminalId/revoke",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("pos.terminal.manage"),async(req,res,next)=>{
 try{return res.json({data:await revokeTerminal(req.tenant!.tenantId,req.store!.id,req.params.terminalId,req.auth!.userId)});}
 catch(e){return next(e);}
});

posRouter.put("/pos/stores/:storeId/terminals/:terminalId/policy",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("pos.terminal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({idleTimeoutMinutes:z.number().int().min(0).max(1440),requireOpenShift:z.boolean()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await updateTerminalPolicy(req.tenant!.tenantId,req.store!.id,req.params.terminalId,{...p.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
posRouter.post("/pos/stores/:storeId/terminals/:terminalId/rotate-secret",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("pos.terminal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{return res.json({data:await rotateTerminalSecret(req.tenant!.tenantId,req.store!.id,req.params.terminalId,req.auth!.userId)});}
 catch(e){return next(e);}
});
posRouter.post("/pos/stores/:storeId/terminals/:terminalId/suspend",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("pos.terminal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{return res.json({data:await setTerminalStatus(req.tenant!.tenantId,req.store!.id,req.params.terminalId,req.auth!.userId,"suspend")});}
 catch(e){return next(e);}
});
posRouter.post("/pos/stores/:storeId/terminals/:terminalId/resume",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("pos.terminal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{return res.json({data:await setTerminalStatus(req.tenant!.tenantId,req.store!.id,req.params.terminalId,req.auth!.userId,"resume")});}
 catch(e){return next(e);}
});
posRouter.post("/pos/stores/:storeId/terminals/:terminalId/report-lost",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("pos.terminal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=z.object({reason:z.string().trim().min(5).max(500)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await reportTerminalLost(req.tenant!.tenantId,req.store!.id,req.params.terminalId,req.auth!.userId,p.data.reason)});
 }catch(e){return next(e);}
});
posRouter.post("/pos/stores/:storeId/terminals/:terminalId/unlock",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("pos.terminal.manage"),requireRecentMfa,async(req,res,next)=>{
 try{return res.json({data:await unlockTerminal(req.tenant!.tenantId,req.store!.id,req.params.terminalId,req.auth!.userId)});}
 catch(e){return next(e);}
});

posRouter.get("/pos/catalogue/search",requireAuth,resolveTenantContext,resolvePosTerminal,
 requireTenantPermission("pos.terminal.use"),requireTenantPermission("pos.catalogue.read"),async(req,res,next)=>{
 try{
  const p=z.object({q:z.string().trim().max(120).default(""),limit:z.coerce.number().int().min(1).max(100).default(25)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await searchPosCatalogue(req.tenant!.tenantId,req.posTerminal!.storeId,p.data.q,p.data.limit)});
 }catch(e){return next(e);}
});
posRouter.post("/pos/pricing/quote",requireAuth,resolveTenantContext,resolvePosTerminal,
 requireTenantPermission("pos.terminal.use"),requireTenantPermission("pos.pricing.quote"),async(req,res,next)=>{
 try{
  const p=z.object({variantId:z.string().uuid(),quantity:z.string().regex(/^\d{1,9}(\.\d{1,3})?$/),asOf:z.string().date().optional()})
   .refine(v=>Number(v.quantity)>0,{message:"Quantity must be positive"}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await quotePosPrice(req.tenant!.tenantId,req.posTerminal!.storeId,p.data)});
 }catch(e){return next(e);}
});

import { createPosPaymentAttempt, confirmPosRazorpayPayment, listPosPaymentAttempts, savePosHardwareProfile, listPosHardwareProfiles } from "./payment-hardware-service.js";

posRouter.post("/pos/payments/razorpay/order", requireAuth, resolveTenantContext, resolvePosTerminal,
 requireTenantPermission("pos.terminal.use"), async (req,res,next) => {
 try {
  const p=z.object({billId:z.string().uuid(),amountMinor:z.number().int().positive().max(1000000000),currencyCode:z.literal("INR").default("INR"),idempotencyKey:z.string().trim().min(12).max(120)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createPosPaymentAttempt(req.tenant!.tenantId,{...p.data,storeId:req.posTerminal!.storeId,terminalId:req.posTerminal!.id,userId:req.auth!.userId})});
 } catch(e) { return next(e); }
});
posRouter.post("/pos/payments/razorpay/confirm", requireAuth, resolveTenantContext, resolvePosTerminal,
 requireTenantPermission("pos.terminal.use"), async (req,res,next) => {
 try {
  const p=z.object({attemptId:z.string().uuid(),orderId:z.string().min(5).max(120),paymentId:z.string().min(5).max(120),signature:z.string().regex(/^[a-f0-9]{64}$/i)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await confirmPosRazorpayPayment(req.tenant!.tenantId,{...p.data,storeId:req.posTerminal!.storeId})});
 } catch(e) { return next(e); }
});
posRouter.get("/pos/payments/bills/:billId/attempts", requireAuth, resolveTenantContext, resolvePosTerminal,
 requireTenantPermission("pos.terminal.use"), async (req,res,next) => {
 try { const p=z.string().uuid().safeParse(req.params.billId); if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await listPosPaymentAttempts(req.tenant!.tenantId,req.posTerminal!.storeId,p.data)});
 } catch(e) { return next(e); }
});
posRouter.get("/pos/hardware/profiles", requireAuth, resolveTenantContext, resolveStoreContext,
 requireStorePermission("pos.terminal.manage"), async (req,res,next) => {
 try { return res.json({data:await listPosHardwareProfiles(req.tenant!.tenantId,req.store!.id)}); } catch(e) { return next(e); }
});
posRouter.put("/pos/hardware/profiles", requireAuth, resolveTenantContext, resolveStoreContext,
 requireStorePermission("pos.terminal.manage"), async (req,res,next) => {
 try {
  const p=z.object({profileCode:z.string().trim().min(2).max(60).regex(/^[A-Za-z0-9._-]+$/),displayName:z.string().trim().min(2).max(120),deviceType:z.enum(["receipt_printer","barcode_scanner","cash_drawer","weighing_scale","payment_terminal"]),config:z.record(z.unknown()).default({}),enabled:z.boolean().default(true)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await savePosHardwareProfile(req.tenant!.tenantId,{...p.data,storeId:req.store!.id,userId:req.auth!.userId})});
 } catch(e) { return next(e); }
});

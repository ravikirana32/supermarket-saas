import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth/middleware.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { resolveStoreContext } from "../stores/middleware.js";
import { requireStorePermission } from "../stores/authorization.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { quotePosPrice,registerTerminal,listTerminals,revokeTerminal,searchPosCatalogue } from "./service.js";
import { resolvePosTerminal } from "./middleware.js";

export const posRouter=Router();

posRouter.post("/pos/terminals/register",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("pos.terminal.manage"),async(req,res,next)=>{
 try{
  const p=z.object({terminalCode:z.string().trim().min(2).max(60).regex(/^[A-Za-z0-9._-]+$/),
   displayName:z.string().trim().min(2).max(120),deviceFingerprint:z.string().min(24).max(256)}).safeParse(req.body);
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

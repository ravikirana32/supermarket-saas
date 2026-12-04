import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth/middleware.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { resolvePosTerminal } from "../pos/middleware.js";
import { createDrawer,openShift,recordCashMovement,closeShift,getShiftReport,getActiveShift,listDrawers,matchCashMovementToJournal,getCashShiftGlReconciliation } from "./service.js";
import { saveDenominationCount,handoverDrawer,recordBankDeposit,matchBankDeposit,getZReport,acknowledgeSafeCustodyDrop } from "./gr07-service.js";
export const cashRouter=Router();
cashRouter.use(requireAuth,resolveTenantContext);
cashRouter.post("/cash/drawers",requireTenantPermission("cash.drawer.manage"),async(req,res,next)=>{
 try{
  const p=z.object({storeId:z.string().uuid(),code:z.string().trim().min(2).max(60).regex(/^[A-Za-z0-9._-]+$/),name:z.string().trim().min(2).max(120)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createDrawer(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
cashRouter.get("/cash/drawers",requireTenantPermission("cash.drawer.manage"),async(req,res,next)=>{
 try{
  const p=z.string().uuid().safeParse(req.query.storeId);
  if(!p.success)return res.status(400).json({error:"STORE_ID_REQUIRED"});
  return res.json({data:await listDrawers(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
cashRouter.post("/cash/shifts/open",resolvePosTerminal,requireTenantPermission("cash.shift.open"),async(req,res,next)=>{
 try{
  const p=z.object({drawerId:z.string().uuid(),currencyCode:z.string().length(3),openingFloatMinor:z.string().regex(/^\d{1,14}$/)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await openShift(req.tenant!.tenantId,req.auth!.userId,{...p.data,storeId:req.posTerminal!.storeId,terminalId:req.posTerminal!.id})});
 }catch(e){return next(e);}
});
cashRouter.get("/cash/shifts/active",resolvePosTerminal,requireTenantPermission("cash.shift.read"),async(req,res,next)=>{
 try{return res.json({data:await getActiveShift(req.tenant!.tenantId,req.auth!.userId,req.posTerminal!.id)});}
 catch(e){return next(e);}
});
cashRouter.post("/cash/shifts/:shiftId/movements",requireTenantPermission("cash.movement.create"),async(req,res,next)=>{
 try{
  const p=z.object({type:z.enum(["cash_in","cash_out","safe_drop"]),amountMinor:z.string().regex(/^\d{1,14}$/),reasonCode:z.string().min(2).max(40),reason:z.string().min(3).max(500),idempotencyKey:z.string().min(12).max(120)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await recordCashMovement(req.tenant!.tenantId,req.auth!.userId,{...p.data,shiftId:req.params.shiftId})});
 }catch(e){return next(e);}
});
cashRouter.post("/cash/shifts/:shiftId/close",requireTenantPermission("cash.shift.close"),async(req,res,next)=>{
 try{
  const p=z.object({countedCashMinor:z.string().regex(/^\d{1,14}$/),closingNote:z.string().max(500).nullable().optional(),approvalReason:z.string().min(5).max(500).nullable().optional(),blindClose:z.boolean().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await closeShift(req.tenant!.tenantId,req.auth!.userId,{...p.data,shiftId:req.params.shiftId,supervisorId:req.auth!.userId})});
 }catch(e){return next(e);}
});
cashRouter.get("/cash/shifts/:shiftId/gl-reconciliation",requireTenantPermission("cash.shift.read"),async(req,res,next)=>{
 try{return res.json({data:await getCashShiftGlReconciliation(req.tenant!.tenantId,req.params.shiftId)});}catch(e){return next(e);}
});
cashRouter.post("/cash/movements/:movementId/gl-match",requireTenantPermission("cash.variance.approve"),requireRecentMfa,async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.movementId),p=z.object({journalEntryId:z.string().uuid(),reason:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await matchCashMovementToJournal(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
cashRouter.get("/cash/shifts/:shiftId/report",requireTenantPermission("cash.shift.read"),async(req,res,next)=>{
 try{return res.json({data:await getShiftReport(req.tenant!.tenantId,req.params.shiftId)});}
 catch(e){return next(e);}
});

cashRouter.put("/cash/shifts/:shiftId/denomination-count",requireTenantPermission("cash.shift.close"),async(req,res,next)=>{
 try{
  const p=z.object({lines:z.array(z.object({denominationMinor:z.string().regex(/^\d{1,14}$/),unitCount:z.number().int().min(0).max(100000)})).min(1).max(30)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await saveDenominationCount(req.tenant!.tenantId,req.auth!.userId,req.params.shiftId,p.data.lines)});
 }catch(e){return next(e);}
});
cashRouter.post("/cash/drawers/handover",requireTenantPermission("cash.shift.open"),async(req,res,next)=>{
 try{
  const p=z.object({fromShiftId:z.string().uuid(),toShiftId:z.string().uuid(),amountMinor:z.string().regex(/^\d{1,14}$/),reason:z.string().min(5).max(500),idempotencyKey:z.string().min(12).max(120)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await handoverDrawer(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
cashRouter.post("/cash/bank-deposits",requireTenantPermission("cash.movement.create"),async(req,res,next)=>{
 try{
  const p=z.object({shiftId:z.string().uuid(),depositReference:z.string().trim().min(3).max(120),amountMinor:z.string().regex(/^\d{1,14}$/)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await recordBankDeposit(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
cashRouter.post("/cash/bank-deposits/:depositId/match",requireTenantPermission("cash.variance.approve"),async(req,res,next)=>{
 try{
  const p=z.object({bankReference:z.string().trim().min(3).max(120)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await matchBankDeposit(req.tenant!.tenantId,req.auth!.userId,req.params.depositId,p.data.bankReference)});
 }catch(e){return next(e);}
});
cashRouter.get("/cash/shifts/:shiftId/z-report",requireTenantPermission("cash.shift.read"),async(req,res,next)=>{
 try{return res.json({data:await getZReport(req.tenant!.tenantId,req.params.shiftId)});}
 catch(e){return next(e);}
});

cashRouter.post("/cash/safe-custody-drops/:dropId/acknowledge",requireTenantPermission("cash.variance.approve"),async(req,res,next)=>{
 try{
  const p=z.object({decision:z.enum(["accepted","rejected"]),receivedAmountMinor:z.string().regex(/^\d{1,14}$/),note:z.string().trim().min(5).max(500)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await acknowledgeSafeCustodyDrop(req.tenant!.tenantId,req.auth!.userId,req.params.dropId,p.data)});
 }catch(e){return next(e);}
});

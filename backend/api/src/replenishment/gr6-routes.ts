import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth/middleware.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { createReplenishmentSchedule, evaluateReplenishmentExceptions, listTransferProposals, listReplenishmentSchedules, listReplenishmentExceptions,
 proposeInterWarehouseTransfers, refreshSalesDemand, reviewReplenishmentException, convertReplenishmentTransfer,
 reviewReplenishmentTransfer } from "./gr6-service.js";

export const replenishmentGr6Router=Router();
replenishmentGr6Router.use(requireAuth,resolveTenantContext);
const uuid=z.string().uuid();
replenishmentGr6Router.post("/replenishment/warehouses/:warehouseId/refresh-demand",requireTenantPermission("replenishment.run.create"),async(req,res,next)=>{
 try{const p=z.object({lookbackDays:z.number().int().min(7).max(365).default(90)}).safeParse(req.body??{});if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await refreshSalesDemand(req.tenant!.tenantId,req.params.warehouseId,p.data.lookbackDays)});}catch(e){return next(e);}
});
replenishmentGr6Router.get("/replenishment/schedules",requireTenantPermission("replenishment.schedule.manage"),async(req,res,next)=>{
 try{return res.json({data:await listReplenishmentSchedules(req.tenant!.tenantId)});}catch(e){return next(e);}
});
replenishmentGr6Router.post("/replenishment/schedules",requireTenantPermission("replenishment.schedule.manage"),async(req,res,next)=>{
 try{const p=z.object({warehouseId:uuid,scheduleCode:z.string().min(1).max(60),intervalHours:z.number().int().min(1).max(720).default(24)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createReplenishmentSchedule(req.tenant!.tenantId,{...p.data,actorUserId:req.auth!.userId})});}catch(e){return next(e);}
});
replenishmentGr6Router.post("/replenishment/transfers/propose",requireTenantPermission("replenishment.transfer.review"),async(req,res,next)=>{
 try{return res.status(201).json({data:await proposeInterWarehouseTransfers(req.tenant!.tenantId)});}catch(e){return next(e);}
});
replenishmentGr6Router.post("/replenishment/transfers/:proposalId/convert",requireTenantPermission("replenishment.transfer.review"),async(req,res,next)=>{
 try{const p=z.object({transferNumber:z.string().min(1).max(60)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await convertReplenishmentTransfer(req.tenant!.tenantId,{proposalId:req.params.proposalId,transferNumber:p.data.transferNumber,actorUserId:req.auth!.userId})});}catch(e){return next(e);}
});
replenishmentGr6Router.get("/replenishment/transfers",requireTenantPermission("replenishment.report.read"),async(req,res,next)=>{
 try{return res.json({data:await listTransferProposals(req.tenant!.tenantId)});}catch(e){return next(e);}
});
replenishmentGr6Router.post("/replenishment/transfers/:proposalId/review",requireTenantPermission("replenishment.transfer.review"),async(req,res,next)=>{
 try{const p=z.object({decision:z.enum(["approved","rejected"])}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await reviewReplenishmentTransfer(req.tenant!.tenantId,{proposalId:req.params.proposalId,actorUserId:req.auth!.userId,...p.data})});}catch(e){return next(e);}
});
replenishmentGr6Router.get("/replenishment/runs/:runId/exceptions",requireTenantPermission("replenishment.report.read"),async(req,res,next)=>{
 try{return res.json({data:await listReplenishmentExceptions(req.tenant!.tenantId,req.params.runId)});}catch(e){return next(e);}
});
replenishmentGr6Router.post("/replenishment/runs/:runId/evaluate-exceptions",requireTenantPermission("replenishment.run.create"),async(req,res,next)=>{
 try{return res.json({data:await evaluateReplenishmentExceptions(req.tenant!.tenantId,req.params.runId)});}catch(e){return next(e);}
});
replenishmentGr6Router.post("/replenishment/exceptions/:exceptionId/review",requireTenantPermission("replenishment.exception.review"),async(req,res,next)=>{
 try{const p=z.object({status:z.enum(["reviewed","resolved","dismissed"]),note:z.string().min(3).max(500)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await reviewReplenishmentException(req.tenant!.tenantId,{exceptionId:req.params.exceptionId,actorUserId:req.auth!.userId,...p.data})});}catch(e){return next(e);}
});

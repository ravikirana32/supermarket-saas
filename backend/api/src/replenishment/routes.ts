import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth/middleware.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { upsertReplenishmentPolicy,listReplenishmentPolicies,createReplenishmentRun,
 getReplenishmentRun,approveReplenishmentRun,convertReplenishmentRun } from "./service.js";

export const replenishmentRouter=Router();
replenishmentRouter.use(requireAuth,resolveTenantContext);
const uuid=z.string().uuid();
const qty=z.string().regex(/^\d{1,12}(\.\d{1,3})?$/);
replenishmentRouter.put("/replenishment/policies",requireTenantPermission("replenishment.policy.manage"),async(req,res,next)=>{
 try{
  const p=z.object({warehouseId:uuid,variantId:uuid,minimumStock:qty,maximumStock:qty,
   reorderPoint:qty,safetyStock:qty,averageDailyDemand:qty,reviewPeriodDays:z.number().int().min(1).max(365),
   preferredSupplierProductId:uuid.nullable().optional(),enabled:z.boolean().default(true),
   forecastMethod:z.enum(["manual","sales_28d","seasonal_90d"]).default("sales_28d"),
   seasonalFactor:z.number().min(0.1).max(5).default(1),maxOrderQuantity:qty.nullable().optional(),
   avoidExpiringBatchesDays:z.number().int().min(0).max(365).default(30)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  if(Number(p.data.maximumStock)<Number(p.data.minimumStock) ||
     Number(p.data.reorderPoint)>Number(p.data.maximumStock))
   return res.status(400).json({error:"INVALID_STOCK_POLICY_RANGE"});
  return res.json({data:await upsertReplenishmentPolicy(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
replenishmentRouter.get("/replenishment/policies",requireTenantPermission("replenishment.policy.read"),async(req,res,next)=>{
 try{const p=z.object({warehouseId:uuid.optional()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listReplenishmentPolicies(req.tenant!.tenantId,p.data.warehouseId)});
 }catch(e){return next(e);}
});
replenishmentRouter.post("/replenishment/runs",requireTenantPermission("replenishment.run.create"),async(req,res,next)=>{
 try{const p=z.object({warehouseId:uuid,runNumber:z.string().min(1).max(60),source:z.enum(["manual","scheduled"]).default("manual")}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createReplenishmentRun(req.tenant!.tenantId,{...p.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
replenishmentRouter.get("/replenishment/runs/:runId",requireTenantPermission("replenishment.report.read"),async(req,res,next)=>{
 try{return res.json({data:await getReplenishmentRun(req.tenant!.tenantId,req.params.runId)});}
 catch(e){return next(e);}
});
replenishmentRouter.post("/replenishment/runs/:runId/approve",requireTenantPermission("replenishment.run.approve"),async(req,res,next)=>{
 try{return res.json({data:await approveReplenishmentRun(req.tenant!.tenantId,{runId:req.params.runId,actorUserId:req.auth!.userId})});}
 catch(e){return next(e);}
});
replenishmentRouter.post("/replenishment/runs/:runId/convert",requireTenantPermission("replenishment.run.convert"),async(req,res,next)=>{
 try{return res.json({data:await convertReplenishmentRun(req.tenant!.tenantId,{runId:req.params.runId,actorUserId:req.auth!.userId})});}
 catch(e){return next(e);}
});

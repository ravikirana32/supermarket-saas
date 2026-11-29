import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth/middleware.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { stockPosition,movementReport,expiryExposure,stockAging,estimatedValuation,replenishmentSummary,
 createStocktake,recordStocktakeCount,recordStocktakeBatchCount,submitStocktake,postStocktake,getStocktake,cancelStocktake } from "./service.js";

export const inventoryReportingRouter=Router();
inventoryReportingRouter.use(requireAuth,resolveTenantContext);
const uuid=z.string().uuid();
const filters=z.object({warehouseId:uuid.optional(),locationId:uuid.optional(),variantId:uuid.optional(),
 from:z.string().datetime().optional(),to:z.string().datetime().optional(),
 days:z.coerce.number().int().min(0).max(3650).optional(),limit:z.coerce.number().int().min(1).max(2000).optional()});
function csvCell(v:unknown){const s=v===null||v===undefined?"":typeof v==="object"?JSON.stringify(v):String(v);return `"${s.replace(/"/g,'""')}"`;}
function sendCsv(res:any,filename:string,rows:any[]){
 const keys=rows.length?Object.keys(rows[0]):[];
 const body=[keys.map(csvCell).join(","),...rows.map(row=>keys.map(k=>csvCell(row[k])).join(","))].join("\r\n");
 res.setHeader("Content-Type","text/csv; charset=utf-8");
 res.setHeader("Content-Disposition",`attachment; filename="${filename}"`);
 return res.send("\uFEFF"+body);
}
async function report(req:any,res:any,next:any,fn:(tenant:string,f:any)=>Promise<any>,filename:string){
 try{const p=filters.safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 const rows=await fn(req.tenant.tenantId,p.data);if(req.query.format==="csv")return sendCsv(res,filename,rows as any[]);
 return res.json({data:rows});}catch(e){return next(e);}
}
inventoryReportingRouter.get("/reports/inventory/stock-position",requireTenantPermission("inventory.reporting.read"),(req,res,next)=>report(req,res,next,stockPosition,"stock-position.csv"));
inventoryReportingRouter.get("/reports/inventory/movements",requireTenantPermission("inventory.reporting.read"),(req,res,next)=>report(req,res,next,movementReport,"stock-movements.csv"));
inventoryReportingRouter.get("/reports/inventory/expiry",requireTenantPermission("inventory.reporting.read"),(req,res,next)=>report(req,res,next,(t,f)=>expiryExposure(t,f.days??30,f.warehouseId),"expiry-exposure.csv"));
inventoryReportingRouter.get("/reports/inventory/aging",requireTenantPermission("inventory.reporting.read"),(req,res,next)=>report(req,res,next,(t,f)=>stockAging(t,f.days??30,f.warehouseId),"stock-aging.csv"));
inventoryReportingRouter.get("/reports/inventory/valuation",requireTenantPermission("inventory.reporting.read"),(req,res,next)=>report(req,res,next,(t,f)=>estimatedValuation(t,f.warehouseId),"estimated-valuation.csv"));
inventoryReportingRouter.get("/reports/inventory/replenishment",requireTenantPermission("inventory.reporting.read"),(req,res,next)=>report(req,res,next,(t,f)=>replenishmentSummary(t,f.warehouseId),"replenishment-summary.csv"));

inventoryReportingRouter.post("/inventory/stocktakes",requireTenantPermission("inventory.stocktake.manage"),async(req,res,next)=>{
 try{const p=z.object({warehouseId:uuid,stocktakeNumber:z.string().trim().min(1).max(60),locationId:uuid.optional(),includeZeroStock:z.boolean().default(false),blindCount:z.boolean().default(false),freezeMovements:z.boolean().default(false),notes:z.string().max(500).nullable().optional()}).safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.status(201).json({data:await createStocktake(req.tenant!.tenantId,{...p.data,actorUserId:req.auth!.userId})});}catch(e){return next(e);}
});
inventoryReportingRouter.get("/inventory/stocktakes/:id",requireTenantPermission("inventory.reporting.read"),async(req,res,next)=>{
 try{return res.json({data:await getStocktake(req.tenant!.tenantId,req.params.id)});}catch(e){return next(e);}
});
inventoryReportingRouter.put("/inventory/stocktakes/:id/batches/:batchLineId/count",requireTenantPermission("inventory.stocktake.manage"),async(req,res,next)=>{
 try{const p=z.object({countedQuantity:z.string().regex(/^\\d{1,15}(\\.\\d{1,3})?$/),note:z.string().max(500).optional()}).safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await recordStocktakeBatchCount(req.tenant!.tenantId,{stocktakeId:req.params.id,batchLineId:req.params.batchLineId,...p.data,actorUserId:req.auth!.userId})});}catch(e){return next(e);}
});
inventoryReportingRouter.put("/inventory/stocktakes/:id/lines/:lineId/count",requireTenantPermission("inventory.stocktake.manage"),async(req,res,next)=>{
 try{const p=z.object({countedQuantity:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/),note:z.string().max(500).optional()}).safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await recordStocktakeCount(req.tenant!.tenantId,{stocktakeId:req.params.id,lineId:req.params.lineId,...p.data,actorUserId:req.auth!.userId})});}catch(e){return next(e);}
});
inventoryReportingRouter.post("/inventory/stocktakes/:id/cancel",requireTenantPermission("inventory.stocktake.manage"),async(req,res,next)=>{
 try{const p=z.object({reason:z.string().trim().min(5).max(500)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await cancelStocktake(req.tenant!.tenantId,{stocktakeId:req.params.id,actorUserId:req.auth!.userId,reason:p.data.reason})});}catch(e){return next(e);}
});
inventoryReportingRouter.post("/inventory/stocktakes/:id/submit",requireTenantPermission("inventory.stocktake.manage"),async(req,res,next)=>{
 try{return res.json({data:await submitStocktake(req.tenant!.tenantId,req.params.id,req.auth!.userId)});}catch(e){return next(e);}
});
inventoryReportingRouter.post("/inventory/stocktakes/:id/post",requireTenantPermission("inventory.stocktake.post"),async(req,res,next)=>{
 try{return res.json({data:await postStocktake(req.tenant!.tenantId,req.params.id,req.auth!.userId)});}catch(e){return next(e);}
});

import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth/middleware.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { setBatchPolicy,createBatch,changeBatchStatus,getFefoAllocation,expiryReport,getBatchTrace } from "./batch-service.js";
import { reserveFefoBatchStock,releaseFefoBatchReservations,fulfillFefoBatchReservations,addBatchCostLayer,batchCostLayerValuation,
 initiateBatchRecall,getBatchRecall,setBatchExpiryAlertPolicy,registerSerialUnit,transitionSerialUnit,listBatches,listBatchExpiryAlerts,listBatchRecalls,closeBatchRecall } from "./batch-operations-service.js";

export const batchRouter=Router();
batchRouter.use(requireAuth,resolveTenantContext);
const uuid=z.string().uuid();
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional();
batchRouter.put("/inventory/variants/:variantId/batch-policy",requireTenantPermission("inventory.batch.manage"),async(req,res,next)=>{
 try{const p=z.object({batchTracking:z.boolean(),requireExpiry:z.boolean(),expiryAlertDays:z.number().int().min(0).max(3650),serialTracking:z.boolean().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await setBatchPolicy(req.tenant!.tenantId,{variantId:req.params.variantId,...p.data})});
 }catch(e){return next(e);}
});
batchRouter.post("/inventory/batches",requireTenantPermission("inventory.batch.manage"),async(req,res,next)=>{
 try{const p=z.object({variantId:uuid,batchCode:z.string().min(1).max(100),supplierReference:z.string().max(120).nullable().optional(),
  manufactureDate:date,receivedDate:date,expiryDate:date,bestBeforeDate:date}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createBatch(req.tenant!.tenantId,{...p.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
batchRouter.post("/inventory/batches/:batchId/status",requireTenantPermission("inventory.batch.quarantine"),async(req,res,next)=>{
 try{const p=z.object({status:z.enum(["active","quarantined","blocked","closed"]),reason:z.string().min(1).max(500)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await changeBatchStatus(req.tenant!.tenantId,{batchId:req.params.batchId,...p.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
batchRouter.post("/inventory/fefo-allocation",requireTenantPermission("inventory.stock.read"),async(req,res,next)=>{
 try{const p=z.object({variantId:uuid,locationId:uuid.nullable().optional(),quantity:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await getFefoAllocation(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
batchRouter.get("/inventory/expiry-report",requireTenantPermission("inventory.expiry.report"),async(req,res,next)=>{
 try{const p=z.object({days:z.coerce.number().int().min(0).max(3650).default(30),warehouseId:uuid.optional()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await expiryReport(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
batchRouter.get("/inventory/batches/:batchId/trace",requireTenantPermission("inventory.batch.read"),async(req,res,next)=>{
 try{return res.json({data:await getBatchTrace(req.tenant!.tenantId,req.params.batchId)});}
 catch(e){return next(e);}
});


batchRouter.post("/inventory/fefo-reservations",requireTenantPermission("inventory.batch.reserve"),async(req,res,next)=>{
 try{const p=z.object({warehouseId:uuid,locationId:uuid,variantId:uuid,quantity:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/),
  referenceType:z.string().min(1).max(40),referenceId:z.string().min(1).max(100),expiresAt:z.string().datetime().nullable().optional(),
  idempotencyKey:z.string().min(8).max(80)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await reserveFefoBatchStock(req.tenant!.tenantId,{...p.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
batchRouter.post("/inventory/fefo-reservations/release",requireTenantPermission("inventory.batch.reserve"),async(req,res,next)=>{
 try{const p=z.object({referenceType:z.string().min(1).max(40),referenceId:z.string().min(1).max(100),idempotencyKey:z.string().min(8).max(80)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await releaseFefoBatchReservations(req.tenant!.tenantId,{...p.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
batchRouter.post("/inventory/fefo-reservations/fulfill",requireTenantPermission("inventory.batch.reserve"),async(req,res,next)=>{
 try{const p=z.object({referenceType:z.string().min(1).max(40),referenceId:z.string().min(1).max(100),idempotencyKey:z.string().min(8).max(80)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await fulfillFefoBatchReservations(req.tenant!.tenantId,{...p.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
batchRouter.post("/inventory/batches/:batchId/cost-layers",requireTenantPermission("inventory.batch.cost.manage"),async(req,res,next)=>{
 try{const p=z.object({warehouseId:uuid,locationId:uuid,quantity:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/),unitCostMinor:z.string().regex(/^\d{1,14}$/),
  currencyCode:z.string().regex(/^[A-Z]{3}$/),sourceType:z.enum(["grn","supplier_invoice","landed_cost","opening_balance","manual"]),sourceId:z.string().max(120).nullable().optional()}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await addBatchCostLayer(req.tenant!.tenantId,{...p.data,batchId:req.params.batchId,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
batchRouter.get("/inventory/reports/batch-cost-valuation",requireTenantPermission("inventory.reporting.read"),async(req,res,next)=>{
 try{const p=z.object({warehouseId:uuid.optional()}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await batchCostLayerValuation(req.tenant!.tenantId,p.data.warehouseId)});
 }catch(e){return next(e);}
});
batchRouter.post("/inventory/batches/:batchId/recalls",requireTenantPermission("inventory.batch.recall"),async(req,res,next)=>{
 try{const p=z.object({recallNumber:z.string().min(1).max(80),severity:z.enum(["low","medium","high","critical"]),reason:z.string().min(5).max(1000),idempotencyKey:z.string().min(8).max(120)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await initiateBatchRecall(req.tenant!.tenantId,{...p.data,batchId:req.params.batchId,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
batchRouter.get("/inventory/batch-recalls/:recallId",requireTenantPermission("inventory.batch.read"),async(req,res,next)=>{
 try{return res.json({data:await getBatchRecall(req.tenant!.tenantId,req.params.recallId)});}catch(e){return next(e);}
});
batchRouter.put("/inventory/warehouses/:warehouseId/batch-expiry-alert-policy",requireTenantPermission("inventory.batch.alert.manage"),async(req,res,next)=>{
 try{const p=z.object({enabled:z.boolean(),alertDays:z.number().int().min(0).max(3650),repeatAfterDays:z.number().int().min(1).max(365)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await setBatchExpiryAlertPolicy(req.tenant!.tenantId,{...p.data,warehouseId:req.params.warehouseId,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
batchRouter.post("/inventory/serial-units",requireTenantPermission("inventory.batch.serial.manage"),async(req,res,next)=>{
 try{const p=z.object({variantId:uuid,batchId:uuid.nullable().optional(),serialNumber:z.string().trim().min(1).max(160),warehouseId:uuid.nullable().optional(),locationId:uuid.nullable().optional()}).refine(v=>Boolean(v.warehouseId)===Boolean(v.locationId),{message:"Warehouse and location must be supplied together"}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await registerSerialUnit(req.tenant!.tenantId,{...p.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});

batchRouter.post("/inventory/serial-units/:serialUnitId/status",requireTenantPermission("inventory.batch.serial.manage"),async(req,res,next)=>{
 try{const p=z.object({status:z.enum(["available","reserved","sold","returned","quarantined","recalled","written_off"]),referenceType:z.string().max(40).nullable().optional(),
  referenceId:z.string().max(120).nullable().optional(),reason:z.string().max(500).nullable().optional(),idempotencyKey:z.string().min(8).max(120)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await transitionSerialUnit(req.tenant!.tenantId,{...p.data,serialUnitId:req.params.serialUnitId,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});

batchRouter.get("/inventory/batches",requireTenantPermission("inventory.batch.read"),async(req,res,next)=>{
 try{const p=z.object({variantId:uuid.optional(),warehouseId:uuid.optional(),status:z.enum(["active","quarantined","blocked","closed"]).optional()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listBatches(req.tenant!.tenantId,p.data)});
 }catch(e){return next(e);}
});
batchRouter.get("/inventory/batch-expiry-alerts",requireTenantPermission("inventory.expiry.report"),async(req,res,next)=>{
 try{const p=z.object({warehouseId:uuid.optional()}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listBatchExpiryAlerts(req.tenant!.tenantId,p.data.warehouseId)});
 }catch(e){return next(e);}
});
batchRouter.get("/inventory/batch-recalls",requireTenantPermission("inventory.batch.read"),async(req,res,next)=>{
 try{return res.json({data:await listBatchRecalls(req.tenant!.tenantId)});}catch(e){return next(e);}
});

batchRouter.post("/inventory/batch-recalls/:recallId/close",requireTenantPermission("inventory.batch.recall"),async(req,res,next)=>{
 try{const p=z.object({reason:z.string().min(5).max(500)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await closeBatchRecall(req.tenant!.tenantId,{recallId:req.params.recallId,reason:p.data.reason,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});

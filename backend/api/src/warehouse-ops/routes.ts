import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../auth/middleware.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { createZone,createBin,createReceipt,addReceiptLine,receiveReceiptLine,completeReceipt,
 createPutawayTask,completePutaway,createPickWave,addPickTask,releasePickWave,cancelPickWave,confirmPick,
 dispatchWave,createTransferOrder,transitionTransfer,reconcileTransfer,getTransfer,listTransfers,inspectReceiptLine,getWarehouseOutboxSummary,retryWarehouseOutboxItem,processWarehouseOutboxBatch,processWarehouseOutboxItem,getWarehouseOperationsDashboard } from "./service.js";

export const warehouseOpsRouter=Router();
warehouseOpsRouter.use(requireAuth,resolveTenantContext);
const uuid=z.string().uuid();
const qty=z.string().regex(/^\d{1,15}(\.\d{1,3})?$/).refine(v=>Number(v)>0);
function route(path:string,permission:string,parse:any,handler:(tenant:string,data:any)=>Promise<any>,status=200){
 warehouseOpsRouter.post(path,requireTenantPermission(permission),async(req,res,next)=>{
  try{const parsed=parse.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
   return res.status(status).json({data:await handler(req.tenant!.tenantId,{...parsed.data,actorUserId:req.auth!.userId})});
  }catch(e){return next(e);}
 });
}
route("/warehouse/zones","warehouse.zone.manage",
 z.object({warehouseId:uuid,code:z.string().min(1).max(40),name:z.string().min(1).max(120),
 zoneType:z.enum(["receiving","storage","picking","dispatch","returns","quarantine"]).optional()}),
 (t,d)=>createZone(t,{...d,zoneType:d.zoneType??"storage"}),201);
route("/warehouse/bins","warehouse.zone.manage",
 z.object({warehouseId:uuid,zoneId:uuid,stockLocationId:uuid,code:z.string().min(1).max(40),capacityQuantity:qty.nullable().optional()}),
 createBin,201);
route("/warehouse/receipts","warehouse.receipt.manage",
 z.object({warehouseId:uuid,receiptNumber:z.string().min(1).max(60),supplierReference:z.string().max(100).nullable().optional(),
  purchaseOrderId:uuid.nullable().optional(),notes:z.string().max(500).nullable().optional()}),
 createReceipt,201);
warehouseOpsRouter.post("/warehouse/receipts/:receiptId/lines",requireTenantPermission("warehouse.receipt.manage"),async(req,res,next)=>{
 try{const parsed=z.object({variantId:uuid,receivingLocationId:uuid,expectedQuantity:qty,purchaseOrderLineId:uuid.optional(),qualityRequired:z.boolean().optional()}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  return res.status(201).json({data:await addReceiptLine(req.tenant!.tenantId,{receiptId:req.params.receiptId,...parsed.data})});
 }catch(e){return next(e);}
});
warehouseOpsRouter.post("/warehouse/receipts/:receiptId/lines/:lineId/receive",requireTenantPermission("warehouse.receipt.manage"),async(req,res,next)=>{
 try{const parsed=z.object({quantity:qty,idempotencyKey:z.string().min(8).max(120),batchId:uuid.optional()}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  return res.status(201).json({data:await receiveReceiptLine(req.tenant!.tenantId,{receiptLineId:req.params.lineId,...parsed.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
warehouseOpsRouter.post("/warehouse/receipts/:receiptId/complete",requireTenantPermission("warehouse.receipt.manage"),async(req,res,next)=>{
 try{return res.json({data:await completeReceipt(req.tenant!.tenantId,req.params.receiptId,req.auth!.userId)});}
 catch(e){return next(e);}
});
route("/warehouse/putaway/tasks","warehouse.putaway.manage",
 z.object({receiptLineId:uuid,destinationLocationId:uuid,quantity:qty}),createPutawayTask,201);
warehouseOpsRouter.post("/warehouse/putaway/tasks/:taskId/complete",requireTenantPermission("warehouse.putaway.manage"),async(req,res,next)=>{
 try{const parsed=z.object({idempotencyKey:z.string().min(8).max(120)}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  return res.json({data:await completePutaway(req.tenant!.tenantId,{taskId:req.params.taskId,...parsed.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
route("/warehouse/pick-waves","warehouse.picking.manage",
 z.object({warehouseId:uuid,waveNumber:z.string().min(1).max(60)}),createPickWave,201);
warehouseOpsRouter.post("/warehouse/pick-waves/:waveId/tasks",requireTenantPermission("warehouse.picking.manage"),async(req,res,next)=>{
 try{const p=z.object({locationId:uuid,variantId:uuid,quantity:qty,idempotencyKey:z.string().min(8).max(80)}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await addPickTask(req.tenant!.tenantId,{...p.data,waveId:req.params.waveId,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
warehouseOpsRouter.post("/warehouse/pick-waves/:waveId/release",requireTenantPermission("warehouse.picking.manage"),async(req,res,next)=>{
 try{return res.json({data:await releasePickWave(req.tenant!.tenantId,req.params.waveId)});}
 catch(e){return next(e);}
});
warehouseOpsRouter.post("/warehouse/pick-waves/:waveId/cancel",requireTenantPermission("warehouse.picking.manage"),async(req,res,next)=>{
 try{const p=z.object({reason:z.string().min(5).max(500)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await cancelPickWave(req.tenant!.tenantId,{waveId:req.params.waveId,reason:p.data.reason,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
warehouseOpsRouter.post("/warehouse/pick-tasks/:taskId/confirm",requireTenantPermission("warehouse.picking.manage"),async(req,res,next)=>{
 try{const parsed=z.object({pickedQuantity:qty,idempotencyKey:z.string().min(8).max(120)}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  return res.json({data:await confirmPick(req.tenant!.tenantId,{taskId:req.params.taskId,...parsed.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
route("/warehouse/dispatches","warehouse.dispatch.manage",
 z.object({waveId:uuid,dispatchNumber:z.string().min(1).max(60)}),dispatchWave,201);
route("/warehouse/transfers","warehouse.transfer.manage",
 z.object({transferNumber:z.string().min(1).max(60),fromWarehouseId:uuid,fromLocationId:uuid,
 toWarehouseId:uuid,toLocationId:uuid,variantId:uuid,batchId:uuid.nullable().optional(),quantity:qty,idempotencyKey:z.string().min(8).max(120)}),
 createTransferOrder,201);
warehouseOpsRouter.post("/warehouse/transfers/:transferId/:action",requireTenantPermission("warehouse.transfer.manage"),async(req,res,next)=>{
 try{const action=z.enum(["approve","dispatch","receive","cancel"]).safeParse(req.params.action);
  if(!action.success)return res.status(400).json({error:"INVALID_TRANSFER_ACTION"});
  return res.json({data:await transitionTransfer(req.tenant!.tenantId,{transferId:req.params.transferId,action:action.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});


warehouseOpsRouter.post("/warehouse/transfers/:transferId/reconcile",
 requireTenantPermission("warehouse.transfer.receive"),async(req,res,next)=>{
 try{
  const parsed=z.object({
   receivedQuantity:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/).default("0"),
   damagedQuantity:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/).default("0"),
   lostQuantity:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/).default("0"),
   idempotencyKey:z.string().min(8).max(120),
   reasonCode:z.enum(["damage_in_transit","loss_in_transit","carrier_discrepancy","other"]).nullable().optional(),
   notes:z.string().max(500).nullable().optional()
  }).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  return res.status(201).json({data:await reconcileTransfer(req.tenant!.tenantId,
   {transferId:req.params.transferId,...parsed.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});
warehouseOpsRouter.get("/warehouse/transfers",requireTenantPermission("warehouse.transfer.audit"),async(req,res,next)=>{
 try{
  const parsed=z.object({status:z.enum(["draft","approved","dispatching","in_transit","partially_received","received","exception","cancelled"]).optional(),
   limit:z.coerce.number().int().min(1).max(200).optional()}).safeParse(req.query);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await listTransfers(req.tenant!.tenantId,parsed.data)});
 }catch(e){return next(e);}
});
warehouseOpsRouter.get("/warehouse/transfers/:transferId",requireTenantPermission("warehouse.transfer.audit"),async(req,res,next)=>{
 try{return res.json({data:await getTransfer(req.tenant!.tenantId,req.params.transferId)});}
 catch(e){return next(e);}
});


warehouseOpsRouter.post("/warehouse/receipts/:receiptId/lines/:lineId/inspect",
 requireTenantPermission("warehouse.receipt.inspect"),async(req,res,next)=>{
 try{
  const parsed=z.object({acceptedQuantity:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/).default("0"),
   rejectedQuantity:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/).default("0"),
   idempotencyKey:z.string().min(8).max(120),
   reasonCode:z.enum(["damaged","expired","temperature_excursion","wrong_item","quality_failure","other"]).nullable().optional(),
   notes:z.string().max(500).nullable().optional()}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  return res.status(201).json({data:await inspectReceiptLine(req.tenant!.tenantId,
   {receiptId:req.params.receiptId,receiptLineId:req.params.lineId,...parsed.data,actorUserId:req.auth!.userId})});
 }catch(e){return next(e);}
});


warehouseOpsRouter.get("/warehouse/operations/outbox",
 requireTenantPermission("warehouse.operations.reconcile"),async(req,res,next)=>{
 try{return res.json({data:await getWarehouseOutboxSummary(req.tenant!.tenantId)});}
 catch(e){return next(e);}
});
warehouseOpsRouter.post("/warehouse/operations/outbox/:outboxId/retry",
 requireTenantPermission("warehouse.operations.reconcile"),async(req,res,next)=>{
 try{
  if(!uuid.safeParse(req.params.outboxId).success)return res.status(400).json({error:"INVALID_OUTBOX_ID"});
  const parsed=z.object({processNow:z.boolean().optional()}).safeParse(req.body??{});
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const queued=await retryWarehouseOutboxItem(req.tenant!.tenantId,req.params.outboxId);
  const processed=parsed.data.processNow===false?null:
   await processWarehouseOutboxItem(req.tenant!.tenantId,`manual:${req.auth!.userId}`,req.params.outboxId);
  return res.json({data:{queued,processed}});
 }catch(e){return next(e);}
});

warehouseOpsRouter.get("/warehouse/operations/dashboard",
 requireTenantPermission("warehouse.operations.reconcile"),async(req,res,next)=>{
 try{
  const parsed=z.object({warehouseId:uuid.optional()}).safeParse(req.query);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await getWarehouseOperationsDashboard(req.tenant!.tenantId,parsed.data.warehouseId)});
 }catch(e){return next(e);}
});

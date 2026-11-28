import { Router } from "express";
import { createStocktake, getStocktake, recordStocktakeCount, finalizeStocktake } from "./stocktake-service.js";
import { z } from "zod";
import { requireAuth } from "../auth/middleware.js";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { createStockLocation, receiveStock, issueStock, damageStock, quarantineStock,
  transferStock, reserveStock, releaseReservation, fulfillReservation, listStock, listMovements,
  submitStockAdjustment, updateAdjustmentPolicy, getAdjustmentPolicy, decideStockAdjustment,
  listAdjustmentRequests, writeOffStock, releaseQuarantinedStock } from "./service.js";

export const inventoryRouter=Router();
inventoryRouter.use(requireAuth,resolveTenantContext);

const locationSchema=z.object({
  warehouseId:z.string().uuid(),code:z.string().trim().min(1).max(40),
  name:z.string().trim().min(1).max(120),
  locationType:z.enum(["storage","receiving","dispatch","quarantine","damaged"]).optional()
});
inventoryRouter.post("/inventory/locations",requireTenantPermission("inventory.location.manage"),async(req,res,next)=>{
  try{
    const parsed=locationSchema.safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.status(201).json({data:await createStockLocation(req.tenant!.tenantId,{
      ...parsed.data,locationType:parsed.data.locationType??"storage"})});
  }catch(e){return next(e);}
});

const mutationSchema=z.object({
  warehouseId:z.string().uuid(),locationId:z.string().uuid(),variantId:z.string().uuid(),batchId:z.string().uuid().nullable().optional(),
  quantity:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/),
  idempotencyKey:z.string().trim().min(8).max(120),
  referenceType:z.string().max(40).nullable().optional(),referenceId:z.string().max(100).nullable().optional(),
  notes:z.string().max(500).nullable().optional(),
  adjustmentDirection:z.enum(["increase","decrease"]).optional()
});
function movementRoute(path:string,permission:string,handler:(tenantId:string,data:any)=>Promise<any>,status=201){
  inventoryRouter.post(path,requireTenantPermission(permission),async(req,res,next)=>{
    try{
      const parsed=mutationSchema.safeParse(req.body);
      if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
      const data=await handler(req.tenant!.tenantId,{...parsed.data,actorUserId:req.auth!.userId});
      return res.status(status).json({data});
    }catch(e){return next(e);}
  });
}

const adjustmentSchema=z.object({
  warehouseId:z.string().uuid(),locationId:z.string().uuid(),variantId:z.string().uuid(),batchId:z.string().uuid().nullable().optional(),
  quantity:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/),
  direction:z.enum(["increase","decrease"]),
  reasonCode:z.enum(["cycle_count","damage_correction","receiving_discrepancy","shrinkage","found_stock","write_off","other"]),
  idempotencyKey:z.string().trim().min(8).max(120),notes:z.string().max(500).nullable().optional()
});
inventoryRouter.post("/inventory/adjustments",requireTenantPermission("inventory.stock.adjust"),async(req,res,next)=>{
  try{
    const parsed=adjustmentSchema.safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    const data=await submitStockAdjustment(req.tenant!.tenantId,{...parsed.data,actorUserId:req.auth!.userId});
    return res.status(data.status==="pending"?202:201).json({data});
  }catch(e){return next(e);}
});
inventoryRouter.get("/inventory/adjustment-policy",requireTenantPermission("inventory.stock.read"),async(req,res,next)=>{
  try{return res.json({data:await getAdjustmentPolicy(req.tenant!.tenantId)});}catch(e){return next(e);}
});
inventoryRouter.put("/inventory/adjustment-policy",requireTenantPermission("inventory.adjustment.policy.manage"),async(req,res,next)=>{
  try{
    const parsed=z.object({approvalThreshold:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/),
      requireApprovalForDecrease:z.boolean()}).safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.json({data:await updateAdjustmentPolicy(req.tenant!.tenantId,{...parsed.data,actorUserId:req.auth!.userId})});
  }catch(e){return next(e);}
});
inventoryRouter.get("/inventory/adjustment-requests",requireTenantPermission("inventory.stock.read"),async(req,res,next)=>{
  try{
    const parsed=z.object({status:z.enum(["pending","approved","rejected","applied"]).default("pending")}).safeParse(req.query);
    if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.json({data:await listAdjustmentRequests(req.tenant!.tenantId,parsed.data.status)});
  }catch(e){return next(e);}
});
inventoryRouter.post("/inventory/adjustment-requests/:requestId/decision",requireTenantPermission("inventory.adjustment.approve"),async(req,res,next)=>{
  try{
    const parsed=z.object({decision:z.enum(["approve","reject"]),decisionNote:z.string().max(500).nullable().optional()}).safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.json({data:await decideStockAdjustment(req.tenant!.tenantId,{
      requestId:req.params.requestId,...parsed.data,actorUserId:req.auth!.userId
    })});
  }catch(e){return next(e);}
});

movementRoute("/inventory/receipts","inventory.stock.receive",receiveStock);
movementRoute("/inventory/issues","inventory.stock.issue",issueStock);
movementRoute("/inventory/damage","inventory.stock.adjust",damageStock);
movementRoute("/inventory/quarantine","inventory.stock.adjust",quarantineStock);
movementRoute("/inventory/quarantine/releases","inventory.stock.adjust",releaseQuarantinedStock);
movementRoute("/inventory/write-offs","inventory.stock.adjust",writeOffStock);

inventoryRouter.post("/inventory/transfers",requireTenantPermission("inventory.stock.transfer"),async(req,res,next)=>{
  try{
    const parsed=z.object({
      fromWarehouseId:z.string().uuid(),fromLocationId:z.string().uuid(),
      toWarehouseId:z.string().uuid(),toLocationId:z.string().uuid(),
      variantId:z.string().uuid(),quantity:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/),
      idempotencyKey:z.string().trim().min(8).max(100),notes:z.string().max(500).nullable().optional()
    }).refine(v=>v.fromLocationId!==v.toLocationId,{message:"Transfer source and destination must differ"}).safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.status(201).json({data:await transferStock(req.tenant!.tenantId,{...parsed.data,actorUserId:req.auth!.userId})});
  }catch(e){return next(e);}
});

inventoryRouter.post("/inventory/reservations",requireTenantPermission("inventory.stock.reserve"),async(req,res,next)=>{
  try{
    const parsed=z.object({
      warehouseId:z.string().uuid(),locationId:z.string().uuid(),variantId:z.string().uuid(),
      quantity:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/),
      referenceType:z.string().min(1).max(40),referenceId:z.string().min(1).max(100),
      expiresAt:z.string().datetime().nullable().optional(),idempotencyKey:z.string().min(8).max(120)
    }).safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.status(201).json({data:await reserveStock(req.tenant!.tenantId,parsed.data)});
  }catch(e){return next(e);}
});
inventoryRouter.post("/inventory/reservations/:reservationId/release",requireTenantPermission("inventory.stock.reserve"),async(req,res,next)=>{
  try{
    const parsed=z.object({idempotencyKey:z.string().min(8).max(120)}).safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.json({data:await releaseReservation(req.tenant!.tenantId,{
      reservationId:req.params.reservationId,idempotencyKey:parsed.data.idempotencyKey,actorUserId:req.auth!.userId})});
  }catch(e){return next(e);}
});

inventoryRouter.get("/inventory/stock",requireTenantPermission("inventory.stock.read"),async(req,res,next)=>{
  try{
    const parsed=z.object({warehouseId:z.string().uuid().optional(),locationId:z.string().uuid().optional(),
      variantId:z.string().uuid().optional()}).safeParse(req.query);
    if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.json({data:await listStock(req.tenant!.tenantId,parsed.data)});
  }catch(e){return next(e);}
});
inventoryRouter.get("/inventory/movements",requireTenantPermission("inventory.stock.read"),async(req,res,next)=>{
  try{
    const parsed=z.object({variantId:z.string().uuid().optional(),locationId:z.string().uuid().optional(),
      limit:z.coerce.number().int().min(1).max(500).optional()}).safeParse(req.query);
    if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.json({data:await listMovements(req.tenant!.tenantId,parsed.data)});
  }catch(e){return next(e);}
});

const stocktakeCreateSchema=z.object({
  warehouseId:z.string().uuid(),stocktakeNumber:z.string().trim().min(1).max(60),
  notes:z.string().max(500).nullable().optional()
});
inventoryRouter.post("/inventory/stocktakes",requireTenantPermission("inventory.stocktake.manage"),async(req,res,next)=>{
  try{
    const parsed=stocktakeCreateSchema.safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.status(201).json({data:await createStocktake(req.tenant!.tenantId,{...parsed.data,actorUserId:req.auth!.userId})});
  }catch(e){return next(e);}
});
inventoryRouter.post("/inventory/stocktakes/:stocktakeId/lines/:lineId/count",requireTenantPermission("inventory.stocktake.manage"),async(req,res,next)=>{
  try{
    const parsed=z.object({countedQuantity:z.string().regex(/^\d{1,15}(\.\d{1,3})?$/)}).safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.json({data:await recordStocktakeCount(req.tenant!.tenantId,{
      stocktakeId:req.params.stocktakeId,lineId:req.params.lineId,...parsed.data,actorUserId:req.auth!.userId
    })});
  }catch(e){return next(e);}
});
inventoryRouter.post("/inventory/stocktakes/:stocktakeId/finalize",requireTenantPermission("inventory.stocktake.manage"),async(req,res,next)=>{
  try{return res.json({data:await finalizeStocktake(req.tenant!.tenantId,{
    stocktakeId:req.params.stocktakeId,actorUserId:req.auth!.userId
  })});}catch(e){return next(e);}
});

inventoryRouter.get("/inventory/stocktakes/:stocktakeId",requireTenantPermission("inventory.stock.read"),async(req,res,next)=>{
  try{return res.json({data:await getStocktake(req.tenant!.tenantId,req.params.stocktakeId)});}
  catch(e){return next(e);}
});

inventoryRouter.post("/inventory/reservations/:reservationId/fulfill",requireTenantPermission("inventory.stock.reserve"),async(req,res,next)=>{
  try{
    const parsed=z.object({idempotencyKey:z.string().trim().min(8).max(120)}).safeParse(req.body);
    if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
    return res.json({data:await fulfillReservation(req.tenant!.tenantId,{
      reservationId:req.params.reservationId,...parsed.data,actorUserId:req.auth!.userId
    })});
  }catch(e){return next(e);}
});

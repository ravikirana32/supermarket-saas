import {Router} from "express";
import {z} from "zod";
import {requireAuth} from "../auth/middleware.js";
import {resolveTenantContext} from "../tenancy/context.js";
import {resolveStoreContext} from "../stores/middleware.js";
import {requireStorePermission} from "../stores/authorization.js";
import {requireTenantPermission} from "../tenancy/authorization.js";
import {getDeliveryConfiguration,saveDeliveryProfile,createServiceZone,updateServiceZone,setServiceZoneEnabled,createDeliverySlots,
 listAvailableDeliverySlots,quoteDelivery,listStoreDeliveries,assignDeliveryDriver,transitionDelivery,
 getCustomerDelivery,getDriverDeliveries,getDeliveryRoutePlan,listStoreDrivers,closeDeliverySlot} from "./service.js";

export const deliveryRouter=Router();
const profileSchema=z.object({
 enabled:z.boolean(),baseFeeMinor:z.string().regex(/^\d{1,14}$/),perKmFeeMinor:z.string().regex(/^\d{1,14}$/),
 freeDeliveryThresholdMinor:z.string().regex(/^\d{1,14}$/).nullable(),maxDeliveryDistanceKm:z.number().min(0.1).max(250).nullable(),
 slotBookingRequired:z.boolean(),slotDurationMinutes:z.number().int().min(15).max(240),
 defaultSlotCapacity:z.number().int().min(1).max(1000),preparationMinutes:z.number().int().min(0).max(1440),
 codEnabled:z.boolean(),deliveryTaxCodeId:z.string().uuid().nullable().optional()
}).strict();
const zoneSchema=z.object({name:z.string().trim().min(2).max(120),stateCode:z.string().length(2).nullable().default(null),enabled:z.boolean().default(true),
 cityNames:z.array(z.string().trim().min(2).max(100)).max(100).default([]),
 postalCodes:z.array(z.string().trim().min(4).max(12)).max(500).default([]),
 centerLatitude:z.number().min(-90).max(90).nullable().default(null),
 centerLongitude:z.number().min(-180).max(180).nullable().default(null),
 radiusKm:z.number().min(0.1).max(250).nullable().default(null)
}).superRefine((v,ctx)=>{
 if((v.centerLatitude===null)!==(v.centerLongitude===null))ctx.addIssue({code:z.ZodIssueCode.custom,path:["centerLongitude"],message:"Latitude and longitude must be supplied together"});
 if(v.radiusKm!==null&&v.centerLatitude===null)ctx.addIssue({code:z.ZodIssueCode.custom,path:["radiusKm"],message:"Radius requires a center coordinate"});
 if(v.centerLatitude!==null&&v.radiusKm===null)ctx.addIssue({code:z.ZodIssueCode.custom,path:["radiusKm"],message:"A center coordinate requires a radius"});
}).strict();
deliveryRouter.use("/stores",requireAuth,resolveTenantContext);
deliveryRouter.get("/stores/:storeId/delivery/config",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{return res.json({data:await getDeliveryConfiguration(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}
});
deliveryRouter.put("/stores/:storeId/delivery/config",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=profileSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await saveDeliveryProfile(req.tenant!.tenantId,req.store!.id,p.data)});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/zones",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=zoneSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.status(201).json({data:await createServiceZone(req.tenant!.tenantId,req.store!.id,p.data)});}catch(e){return next(e);}
});
deliveryRouter.put("/stores/:storeId/delivery/zones/:zoneId",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=zoneSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await updateServiceZone(req.tenant!.tenantId,req.store!.id,req.params.zoneId,p.data)});}catch(e){return next(e);}
});
deliveryRouter.patch("/stores/:storeId/delivery/zones/:zoneId/enabled",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({enabled:z.boolean()}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await setServiceZoneEnabled(req.tenant!.tenantId,req.store!.id,req.params.zoneId,p.data.enabled)});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/slots/generate",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({startsAt:z.string().datetime(),count:z.number().int().min(1).max(48),
  capacity:z.number().int().min(1).max(1000).optional(),durationMinutes:z.number().int().min(15).max(240).optional()}).safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.status(201).json({data:await createDeliverySlots(req.tenant!.tenantId,req.store!.id,p.data)});}catch(e){return next(e);}
});
deliveryRouter.get("/stores/:storeId/delivery/slots",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().datetime(),to:z.string().datetime()}).safeParse(req.query);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await listAvailableDeliverySlots(req.tenant!.tenantId,req.store!.id,p.data.from,p.data.to)});}catch(e){return next(e);}
});

deliveryRouter.get("/stores/:storeId/delivery/drivers",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{return res.json({data:await listStoreDrivers(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/slots/:slotId/close",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{return res.json({data:await closeDeliverySlot(req.tenant!.tenantId,req.store!.id,req.params.slotId)});}catch(e){return next(e);}
});

deliveryRouter.post("/stores/:storeId/delivery/route-plan",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({deliveryIds:z.array(z.string().uuid()).min(1).max(100),
  startLatitude:z.number().min(-90).max(90),startLongitude:z.number().min(-180).max(180)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await getDeliveryRoutePlan(req.tenant!.tenantId,req.store!.id,p.data.deliveryIds,
   {latitude:p.data.startLatitude,longitude:p.data.startLongitude})});
 }catch(e){return next(e);}
});

deliveryRouter.get("/stores/:storeId/deliveries",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({status:z.enum(["queued","assigned","accepted","picked_up","in_transit","delivered","failed","returned","cancelled"]).optional()}).safeParse(req.query);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await listStoreDeliveries(req.tenant!.tenantId,req.store!.id,p.data.status)});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/deliveries/:deliveryId/assign",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({driverUserId:z.string().uuid()}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await assignDeliveryDriver(req.tenant!.tenantId,req.store!.id,req.params.deliveryId,p.data.driverUserId,req.auth!.userId)});}catch(e){return next(e);}
});
deliveryRouter.patch("/stores/:storeId/deliveries/:deliveryId/status",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({status:z.enum(["accepted","picked_up","in_transit","delivered","failed","returned","cancelled"]),note:z.string().max(500).nullable().optional()}).safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await transitionDelivery(req.tenant!.tenantId,req.params.deliveryId,req.auth!.userId,p.data.status,p.data.note,false,req.store!.id)});}catch(e){return next(e);}
});

deliveryRouter.get("/commerce/orders/:orderId/delivery",requireAuth,resolveTenantContext,requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{return res.json({data:await getCustomerDelivery(req.tenant!.tenantId,req.auth!.userId,req.params.orderId)});}catch(e){return next(e);}
});
deliveryRouter.get("/delivery/driver/jobs",requireAuth,resolveTenantContext,async(req,res,next)=>{
 try{return res.json({data:await getDriverDeliveries(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}
});
deliveryRouter.patch("/delivery/driver/jobs/:deliveryId/status",requireAuth,resolveTenantContext,async(req,res,next)=>{
 try{const p=z.object({status:z.enum(["accepted","picked_up","in_transit","delivered","failed","returned"]),note:z.string().max(500).nullable().optional()}).safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await transitionDelivery(req.tenant!.tenantId,req.params.deliveryId,req.auth!.userId,p.data.status,p.data.note,true,null)});}catch(e){return next(e);}
});

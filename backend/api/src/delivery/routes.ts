import {Router} from "express";
import {saveShiprocketCredentials,getShiprocketCredentialStatus,getShiprocketWebhookSecret,rotateShiprocketWebhookSecret,rotateShiprocketEncryptionKey,disableShiprocketCredentials} from "./credential-vault.js";
import {importShiprocketCarrierStatement,getShiprocketCarrierStatementBatch,getShiprocketCarrierDiscrepancies,resolveShiprocketCarrierSettlementEntry,postShiprocketCarrierSettlementEntry} from "./carrier-settlement-service.js";
import {testShiprocketCredentials} from "./shiprocket-client.js";
import {saveDelhiveryCredentials,getDelhiveryCredentialStatus,disableDelhiveryCredentials,getDelhiveryWebhookSecret,rotateDelhiveryWebhookSecret,rotateDelhiveryEncryptionKey} from "./delhivery-credential-vault.js";
import {checkDelhiveryPincodeServiceability,testDelhiveryCredentials} from "./delhivery-client.js";
import {createHmac,timingSafeEqual} from "node:crypto";
import {z} from "zod";
import {requireAuth,requireRecentMfa} from "../auth/middleware.js";
import {resolveTenantContext} from "../tenancy/context.js";
import {resolveStoreContext} from "../stores/middleware.js";
import {requireStorePermission} from "../stores/authorization.js";
import {requireTenantPermission} from "../tenancy/authorization.js";
import {createCarrierShipment,listCarrierShipments,reconcileCarrierShipment,refreshCarrierTracking,getCarrierLabel,normalizeCarrierWebhook,applyCarrierDeliveryWebhook,getShiprocketCourierOptions,cancelShiprocketCarrierShipment,reconcileShiprocketCarrierCancellation,cancelDelhiveryCarrierShipment,reconcileDelhiveryCarrierCancellation,reconcileDelhiveryPickupRequest,reconcileDelhiveryPickupBatch,requestDelhiveryPickupForShipment,performDelhiveryCarrierNdrAction,getDelhiveryCarrierNdrActionStatus,listShiprocketNdrForStore,performShiprocketNdrAction,getShiprocketCarrierNdrActionStatus,reconcileShiprocketPickupRequest,reconcileShiprocketPickupBatch} from "./carrier-adapter.js";
import {createDriverInvitation,listDriverInvitations,revokeDriverInvitation,acceptDriverInvitation,listStoreDriverProfiles} from "./driver-onboarding-service.js";
import {createDriverShiftTemplate,listDriverShiftTemplates,setDriverShiftTemplateStatus,generateDriverShiftAvailability} from "./driver-shift-template-service.js";
import {createDriverShiftException,listDriverShiftExceptions,cancelDriverShiftException} from "./driver-shift-template-service.js";
import {getDeliveryConfiguration,saveDeliveryProfile,createServiceZone,updateServiceZone,setServiceZoneEnabled,createDeliverySlots,generateRecurringDeliverySlots,listDeliveryBlackoutDates,createDeliveryBlackoutDate,importDeliveryBlackoutDates,importDeliveryHolidayFeed,deleteDeliveryBlackoutDate,listDeliverySpecialHours,upsertDeliverySpecialHours,deleteDeliverySpecialHours,listDeliveryRecurringHolidayTemplates,upsertDeliveryRecurringHolidayTemplate,deleteDeliveryRecurringHolidayTemplate,buildDeliveryDispatchPlan,applyDeliveryDispatchPlan,
 listAvailableDeliverySlots,quoteDelivery,listStoreDeliveries,assignDeliveryDriver,transitionDelivery,listDriverAvailability,createDriverAvailability,setDriverAvailabilityStatus,
 getCustomerDelivery,getCustomerDeliveryEvidence,createCustomerDeliveryDispute,listStoreDeliveryDisputes,reviewStoreDeliveryDispute,getDriverDeliveries,getDeliveryRoutePlan,listStoreDrivers,closeDeliverySlot,recordDriverLocation,issueDeliveryProofOtp,submitDeliveryProof,getCustomerDeliveryProofPhoto,getDeliveryLabelData,applyExternalCarrierNativeStatus} from "./service.js";

export const deliveryRouter=Router();
const profileSchema=z.object({
 enabled:z.boolean(),baseFeeMinor:z.string().regex(/^\d{1,14}$/),perKmFeeMinor:z.string().regex(/^\d{1,14}$/),
 freeDeliveryThresholdMinor:z.string().regex(/^\d{1,14}$/).nullable(),maxDeliveryDistanceKm:z.number().min(0.1).max(250).nullable(),
 slotBookingRequired:z.boolean(),slotDurationMinutes:z.number().int().min(15).max(240),
 defaultSlotCapacity:z.number().int().min(1).max(1000),preparationMinutes:z.number().int().min(0).max(1440),
 codEnabled:z.boolean(),deliveryTaxCodeId:z.string().uuid().nullable().optional(),
 weeklySlotSchedule:z.array(z.object({weekday:z.number().int().min(0).max(6),enabled:z.boolean(),
  opensAt:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),closesAt:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)}).strict()).max(7).default([]),
 slotCutoffMinutes:z.number().int().min(0).max(1440).default(0),slotGenerationDays:z.number().int().min(1).max(30).default(14)
}).strict().superRefine((v,ctx)=>{const days=v.weeklySlotSchedule.map(x=>x.weekday);if(new Set(days).size!==days.length)ctx.addIssue({code:z.ZodIssueCode.custom,path:["weeklySlotSchedule"],message:"Each weekday may be configured once"});for(let i=0;i<v.weeklySlotSchedule.length;i++)if(v.weeklySlotSchedule[i].enabled&&v.weeklySlotSchedule[i].closesAt<=v.weeklySlotSchedule[i].opensAt)ctx.addIssue({code:z.ZodIssueCode.custom,path:["weeklySlotSchedule",i,"closesAt"],message:"Closing time must be after opening time"});});
const coordinateSchema=z.tuple([z.number().min(-180).max(180),z.number().min(-90).max(90)]);
const ringSchema=z.array(coordinateSchema).min(4);
const polygonSchema=z.union([z.object({type:z.literal("Polygon"),coordinates:z.array(ringSchema).min(1)}).strict(),z.object({type:z.literal("MultiPolygon"),coordinates:z.array(z.array(ringSchema).min(1)).min(1)}).strict()]).nullable().optional();
const zoneSchema=z.object({name:z.string().trim().min(2).max(120),stateCode:z.string().length(2).nullable().default(null),enabled:z.boolean().default(true),
 cityNames:z.array(z.string().trim().min(2).max(100)).max(100).default([]),
 postalCodes:z.array(z.string().trim().min(4).max(12)).max(500).default([]),
 centerLatitude:z.number().min(-90).max(90).nullable().default(null),
 centerLongitude:z.number().min(-180).max(180).nullable().default(null),
 radiusKm:z.number().min(0.1).max(250).nullable().default(null),polygonGeoJson:polygonSchema
}).superRefine((v,ctx)=>{
 if((v.centerLatitude===null)!==(v.centerLongitude===null))ctx.addIssue({code:z.ZodIssueCode.custom,path:["centerLongitude"],message:"Latitude and longitude must be supplied together"});
 if(v.radiusKm!==null&&v.centerLatitude===null)ctx.addIssue({code:z.ZodIssueCode.custom,path:["radiusKm"],message:"Radius requires a center coordinate"});
 if(v.centerLatitude!==null&&v.radiusKm===null)ctx.addIssue({code:z.ZodIssueCode.custom,path:["radiusKm"],message:"A center coordinate requires a radius"});

}).strict();
deliveryRouter.use("/stores",requireAuth,resolveTenantContext);

deliveryRouter.post("/stores/:storeId/delivery/drivers/invitations",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{
  const p=z.object({inviteeUserId:z.string().uuid(),expiresInHours:z.number().int().min(1).max(168).default(72)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createDriverInvitation(req.tenant!.tenantId,req.store!.id,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
deliveryRouter.get("/stores/:storeId/delivery/drivers/invitations",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{return res.json({data:await listDriverInvitations(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}
});
deliveryRouter.get("/stores/:storeId/delivery/drivers/profiles",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{return res.json({data:await listStoreDriverProfiles(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}
});
deliveryRouter.delete("/stores/:storeId/delivery/drivers/invitations/:invitationId",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.invitationId);if(!id.success)return res.status(400).json({error:"INVALID_INVITATION_ID"});return res.json({data:await revokeDriverInvitation(req.tenant!.tenantId,req.store!.id,id.data)});}catch(e){return next(e);}
});
deliveryRouter.post("/driver/invitations/accept",requireAuth,resolveTenantContext,async(req,res,next)=>{
 try{const p=z.object({token:z.string().min(40).max(60)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await acceptDriverInvitation(req.tenant!.tenantId,req.auth!.userId,p.data.token)});}catch(e){return next(e);}
});


deliveryRouter.get("/stores/:storeId/delivery/drivers/shift-exceptions",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({driverUserId:z.string().uuid().optional(),from:z.string().datetime().optional(),to:z.string().datetime().optional()}).strict().safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await listDriverShiftExceptions(req.tenant!.tenantId,req.store!.id,p.data)});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/drivers/:driverUserId/shift-exceptions",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.driverUserId),p=z.object({startsAt:z.string().datetime(),endsAt:z.string().datetime(),reason:z.string().trim().min(5).max(500),idempotencyKey:z.string().trim().min(12).max(160)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.status(201).json({data:await createDriverShiftException(req.tenant!.tenantId,req.store!.id,req.auth!.userId,{...p.data,driverUserId:id.data})});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/drivers/shift-exceptions/:exceptionId/cancel",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.exceptionId),p=z.object({reason:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await cancelDriverShiftException(req.tenant!.tenantId,req.store!.id,req.auth!.userId,id.data,p.data.reason)});}catch(e){return next(e);}
});
deliveryRouter.get("/stores/:storeId/delivery/drivers/shift-templates",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({driverUserId:z.string().uuid().optional()}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await listDriverShiftTemplates(req.tenant!.tenantId,req.store!.id,p.data.driverUserId)});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/drivers/:driverUserId/shift-templates",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.driverUserId),p=z.object({weekday:z.number().int().min(0).max(6),
  startsAtLocal:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),endsAtLocal:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  timezone:z.string().min(1).max(80),validFrom:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  validUntil:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),note:z.string().trim().max(240).nullable().optional()}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.status(201).json({data:await createDriverShiftTemplate(req.tenant!.tenantId,req.store!.id,req.auth!.userId,{...p.data,driverUserId:id.data,validUntil:p.data.validUntil??null,note:p.data.note??null})});
 }catch(e){return next(e);}
});
deliveryRouter.patch("/stores/:storeId/delivery/drivers/shift-templates/:templateId/status",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.templateId),p=z.object({status:z.enum(["active","paused"])}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await setDriverShiftTemplateStatus(req.tenant!.tenantId,req.store!.id,id.data,p.data.status)});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/drivers/shift-templates/generate",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({fromDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),toDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),driverUserId:z.string().uuid().nullable().optional()}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await generateDriverShiftAvailability(req.tenant!.tenantId,req.store!.id,req.auth!.userId,{...p.data,driverUserId:p.data.driverUserId??null})});}catch(e){return next(e);}
});


deliveryRouter.post("/stores/:storeId/delivery/:deliveryId/external-carrier/native-transition",resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.deliveryId),p=z.object({status:z.enum(["picked_up","in_transit"]),note:z.string().trim().max(500).nullable().optional()}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await applyExternalCarrierNativeStatus(req.tenant!.tenantId,req.store!.id,id.data,req.auth!.userId,p.data.status,p.data.note??null)});
 }catch(e){return next(e);}
});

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

deliveryRouter.get("/stores/:storeId/delivery/recurring-holiday-templates",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{return res.json({data:await listDeliveryRecurringHolidayTemplates(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/recurring-holiday-templates",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{
  const p=z.object({ruleType:z.enum(["fixed_date","nth_weekday"]),month:z.number().int().min(1).max(12),day:z.number().int().min(1).max(31).nullable().optional(),weekday:z.number().int().min(0).max(6).nullable().optional(),ordinal:z.number().int().refine(v=>v===-1||(v>=1&&v<=5)).nullable().optional(),reason:z.string().trim().max(240).nullable().optional(),active:z.boolean().default(true)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await upsertDeliveryRecurringHolidayTemplate(req.tenant!.tenantId,req.store!.id,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
deliveryRouter.delete("/stores/:storeId/delivery/recurring-holiday-templates/:templateId",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.templateId);if(!id.success)return res.status(400).json({error:"INVALID_RECURRING_HOLIDAY_TEMPLATE_ID"});return res.json({data:await deleteDeliveryRecurringHolidayTemplate(req.tenant!.tenantId,req.store!.id,id.data)});}catch(e){return next(e);}
});
deliveryRouter.get("/stores/:storeId/delivery/special-hours",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({fromDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),toDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)}).strict().safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});if(p.data.toDate<p.data.fromDate)return res.status(400).json({error:"INVALID_SPECIAL_HOURS_RANGE"});return res.json({data:await listDeliverySpecialHours(req.tenant!.tenantId,req.store!.id,p.data.fromDate,p.data.toDate)});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/special-hours",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{
  const p=z.object({specialDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),isClosed:z.boolean(),opensAtLocal:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),closesAtLocal:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),capacityOverride:z.number().int().min(1).max(1000).nullable().optional(),reason:z.string().trim().max(240).nullable().optional()}).strict().superRefine((v,ctx)=>{if(v.isClosed){if(v.opensAtLocal||v.closesAtLocal)ctx.addIssue({code:z.ZodIssueCode.custom,path:["opensAtLocal"],message:"Closed days must not include hours"});}else if(!v.opensAtLocal||!v.closesAtLocal||v.closesAtLocal<=v.opensAtLocal)ctx.addIssue({code:z.ZodIssueCode.custom,path:["closesAtLocal"],message:"Open special hours require a valid start and end"});}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await upsertDeliverySpecialHours(req.tenant!.tenantId,req.store!.id,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
deliveryRouter.delete("/stores/:storeId/delivery/special-hours/:specialHoursId",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.specialHoursId);if(!id.success)return res.status(400).json({error:"INVALID_SPECIAL_HOURS_ID"});return res.json({data:await deleteDeliverySpecialHours(req.tenant!.tenantId,req.store!.id,id.data)});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/slots/generate-recurring",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({fromDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),toDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.status(201).json({data:await generateRecurringDeliverySlots(req.tenant!.tenantId,req.store!.id,p.data.fromDate,p.data.toDate)});}catch(e){return next(e);}
});
deliveryRouter.get("/stores/:storeId/delivery/blackout-dates",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({fromDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),toDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)}).safeParse(req.query);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await listDeliveryBlackoutDates(req.tenant!.tenantId,req.store!.id,p.data.fromDate,p.data.toDate)});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/blackout-dates",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({blackoutDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),startsAtLocal:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),endsAtLocal:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),reason:z.string().trim().max(240).nullable().optional()}).strict().superRefine((v,ctx)=>{if((v.startsAtLocal??null)!==(v.endsAtLocal??null))ctx.addIssue({code:z.ZodIssueCode.custom,path:["endsAtLocal"],message:"Both partial-day closure times are required"});if(v.startsAtLocal&&v.endsAtLocal&&v.endsAtLocal<=v.startsAtLocal)ctx.addIssue({code:z.ZodIssueCode.custom,path:["endsAtLocal"],message:"Closure end must be after start"});}).safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.status(201).json({data:await createDeliveryBlackoutDate(req.tenant!.tenantId,req.store!.id,req.auth!.userId,p.data)});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/blackout-dates/import-feed",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{
  const p=z.object({providerCode:z.string().trim().regex(/^[A-Za-z0-9_-]{2,60}$/),fromDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),toDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await importDeliveryHolidayFeed(req.tenant!.tenantId,req.store!.id,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/blackout-dates/import",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{
  const p=z.object({entries:z.array(z.object({blackoutDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),reason:z.string().trim().max(240).nullable().optional()}).strict()).min(1).max(500)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const dates=p.data.entries.map(x=>x.blackoutDate);if(new Set(dates).size!==dates.length)return res.status(400).json({error:"DUPLICATE_BLACKOUT_DATES"});
  return res.status(201).json({data:await importDeliveryBlackoutDates(req.tenant!.tenantId,req.store!.id,req.auth!.userId,p.data.entries)});
 }catch(e){return next(e);}
});

deliveryRouter.delete("/stores/:storeId/delivery/blackout-dates/:blackoutId",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.blackoutId);if(!id.success)return res.status(400).json({error:"INVALID_BLACKOUT_ID"});
 return res.json({data:await deleteDeliveryBlackoutDate(req.tenant!.tenantId,req.store!.id,id.data)});}catch(e){return next(e);}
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


deliveryRouter.get("/stores/:storeId/delivery/driver-availability",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({from:z.string().datetime(),to:z.string().datetime()}).refine(v=>new Date(v.to)>new Date(v.from)).safeParse(req.query);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await listDriverAvailability(req.tenant!.tenantId,req.store!.id,p.data.from,p.data.to)});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/drivers/:driverUserId/availability",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({startsAt:z.string().datetime(),endsAt:z.string().datetime(),status:z.enum(["available","unavailable"]).default("available"),note:z.string().trim().max(240).nullable().optional()}).strict().safeParse(req.body);
 const driver=z.string().uuid().safeParse(req.params.driverUserId);if(!p.success||!driver.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
 return res.status(201).json({data:await createDriverAvailability(req.tenant!.tenantId,req.store!.id,driver.data,{...p.data,actorUserId:req.auth!.userId})});}catch(e){return next(e);}
});
deliveryRouter.patch("/stores/:storeId/delivery/driver-availability/:windowId",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.windowId),p=z.object({status:z.enum(["available","unavailable"])}).strict().safeParse(req.body);
 if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 return res.json({data:await setDriverAvailabilityStatus(req.tenant!.tenantId,req.store!.id,id.data,p.data.status)});}catch(e){return next(e);}
});

deliveryRouter.get("/stores/:storeId/delivery/drivers",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{return res.json({data:await listStoreDrivers(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/slots/:slotId/close",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{return res.json({data:await closeDeliverySlot(req.tenant!.tenantId,req.store!.id,req.params.slotId)});}catch(e){return next(e);}
});


deliveryRouter.post("/stores/:storeId/delivery/dispatch-plan",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({deliveryIds:z.array(z.string().uuid()).min(1).max(100),startLatitude:z.number().min(-90).max(90),startLongitude:z.number().min(-180).max(180)}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await buildDeliveryDispatchPlan(req.tenant!.tenantId,req.store!.id,p.data.deliveryIds,{latitude:p.data.startLatitude,longitude:p.data.startLongitude})});}catch(e){return next(e);}
});
deliveryRouter.post("/stores/:storeId/delivery/dispatch-plan/apply",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({assignments:z.array(z.object({deliveryId:z.string().uuid(),driverUserId:z.string().uuid()}).strict()).min(1).max(100)}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await applyDeliveryDispatchPlan(req.tenant!.tenantId,req.store!.id,req.auth!.userId,p.data.assignments)});}catch(e){return next(e);}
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

const de=(v:unknown)=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
deliveryRouter.get("/stores/:storeId/deliveries/:deliveryId/label",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const d=await getDeliveryLabelData(req.tenant!.tenantId,req.store!.id,req.params.deliveryId),a=typeof d.address==="string"?JSON.parse(d.address):d.address;const address=[a?.line1,a?.line2,a?.city,a?.stateCode,a?.postalCode,a?.countryCode].filter(Boolean).map(de).join(", ");const html=`<!doctype html><html><head><meta charset="utf-8"><title>Delivery ${de(d.trackingCode)}</title><style>body{font:14px Arial;margin:20px}.label{width:100mm;min-height:120mm;border:2px solid #111;padding:10mm}.tracking{font:700 22px monospace;border:1px dashed #555;padding:12px;text-align:center}@media print{body{margin:0}.label{border:0}}</style></head><body><main class="label"><h2>${de(d.storeName)}</h2><p>ORDER ${de(d.orderNumber)}</p><h3>SHIP TO</h3><b>${de(d.recipientName)}</b><p>${address}</p><p>${de(d.recipientPhone)}</p><div class="tracking">${de(d.trackingCode)}</div></main><script>window.print()</script></body></html>`;res.setHeader("Cache-Control","private, no-store");return res.type("html").send(html);}catch(e){return next(e);}});
deliveryRouter.post("/delivery/driver/jobs/:deliveryId/location",requireAuth,resolveTenantContext,async(req,res,next)=>{try{const p=z.object({latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180),accuracyMeters:z.number().min(0).max(10000).nullable().optional(),recordedAt:z.string().datetime().optional(),clientEventKey:z.string().min(1).max(120).regex(/^[A-Za-z0-9:._-]+$/).optional()}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.status(201).json({data:await recordDriverLocation(req.tenant!.tenantId,req.auth!.userId,req.params.deliveryId,p.data)});}catch(e){return next(e);}});
deliveryRouter.post("/delivery/driver/jobs/:deliveryId/proof-otp",requireAuth,resolveTenantContext,async(req,res,next)=>{try{return res.status(202).json({data:await issueDeliveryProofOtp(req.tenant!.tenantId,req.auth!.userId,req.params.deliveryId)});}catch(e){return next(e);}});
deliveryRouter.post("/delivery/driver/jobs/:deliveryId/proof",requireAuth,resolveTenantContext,async(req,res,next)=>{try{const p=z.object({recipientName:z.string().trim().min(2).max(180),signatureText:z.string().trim().min(2).max(500),otpCode:z.string().regex(/^\d{6}$/),photoDataUrl:z.string().max(850000).nullable().optional()}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.status(201).json({data:await submitDeliveryProof(req.tenant!.tenantId,req.auth!.userId,req.params.deliveryId,p.data)});}catch(e){return next(e);}});

deliveryRouter.get("/commerce/orders/:orderId/delivery/evidence",requireAuth,resolveTenantContext,requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{return res.json({data:await getCustomerDeliveryEvidence(req.tenant!.tenantId,req.auth!.userId,req.params.orderId)});}catch(e){return next(e);}
});
deliveryRouter.post("/commerce/orders/:orderId/delivery/disputes",requireAuth,resolveTenantContext,requireTenantPermission("commerce.order.read"),async(req,res,next)=>{
 try{const p=z.object({category:z.enum(["not_received","damaged","missing_items","wrong_recipient","late_delivery","other"]),
  description:z.string().trim().min(10).max(1200),idempotencyKey:z.string().min(12).max(120)}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.status(201).json({data:await createCustomerDeliveryDispute(req.tenant!.tenantId,req.auth!.userId,req.params.orderId,p.data)});}catch(e){return next(e);}
});
deliveryRouter.get("/stores/:storeId/delivery/disputes",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const p=z.object({status:z.enum(["open","in_review","resolved","rejected"]).optional()}).safeParse(req.query);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await listStoreDeliveryDisputes(req.tenant!.tenantId,req.store!.id,p.data.status)});}catch(e){return next(e);}
});
deliveryRouter.patch("/stores/:storeId/delivery/disputes/:disputeId",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.disputeId),p=z.object({status:z.enum(["in_review","resolved","rejected"]),resolutionNote:z.string().trim().max(1200).nullable().optional()}).strict().safeParse(req.body);
 if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 return res.json({data:await reviewStoreDeliveryDispute(req.tenant!.tenantId,req.store!.id,req.auth!.userId,id.data,p.data)});}catch(e){return next(e);}
});

deliveryRouter.get("/commerce/orders/:orderId/delivery/proof-photo",requireAuth,resolveTenantContext,requireTenantPermission("commerce.order.read"),async(req,res,next)=>{try{const p=await getCustomerDeliveryProofPhoto(req.tenant!.tenantId,req.auth!.userId,req.params.orderId);res.setHeader("Content-Type",p.mimeType);res.setHeader("Cache-Control","private, no-store");return res.send(p.bytes);}catch(e){return next(e);}});
deliveryRouter.post("/delivery/carriers/:carrierCode/tenants/:tenantId/webhooks",async(req,res,next)=>{try{const raw=(req as typeof req & {rawBody?:Buffer}).rawBody;if(!raw)return res.status(400).json({error:"RAW_WEBHOOK_BODY_REQUIRED"});const carrierCode=req.params.carrierCode;if(!z.string().uuid().safeParse(req.params.tenantId).success||!/^[A-Za-z0-9_-]{2,60}$/.test(carrierCode)||["__proto__","prototype","constructor"].includes(carrierCode))return res.status(401).json({error:"INVALID_CARRIER_SIGNATURE"});if(carrierCode==="shiprocket"){const expected=await getShiprocketWebhookSecret(req.params.tenantId),provided=String(req.header("x-api-key")??"");if(typeof expected!=="string"||expected.length<16)return res.status(401).json({error:"SHIPROCKET_WEBHOOK_NOT_CONFIGURED"});const left=Buffer.from(expected),right=Buffer.from(provided);if(left.length!==right.length||!timingSafeEqual(left,right))return res.status(401).json({error:"INVALID_CARRIER_SIGNATURE"});}else{const sig=String(req.header("x-carrier-signature")??"").replace(/^sha256=/,"");if(!/^[a-f0-9]{64}$/i.test(sig))return res.status(401).json({error:"INVALID_CARRIER_SIGNATURE"});let cfg:any={};try{cfg=JSON.parse(process.env.DELIVERY_CARRIER_WEBHOOK_SECRETS_JSON??"{}");}catch{return res.status(503).json({error:"CARRIER_WEBHOOK_CONFIGURATION_INVALID"});}const secret=cfg?.[req.params.tenantId]?.[carrierCode];if(typeof secret!=="string"||secret.length<1)return res.status(401).json({error:"CARRIER_WEBHOOK_NOT_CONFIGURED"});const expected=createHmac("sha256",secret).update(raw).digest(),given=Buffer.from(sig,"hex");if(expected.length!==given.length||!timingSafeEqual(expected,given))return res.status(401).json({error:"INVALID_CARRIER_SIGNATURE"});}const p=z.object({eventId:z.string().min(1).max(180),trackingCode:z.string().min(1).max(48),status:z.string().min(1).max(80),note:z.string().max(500).nullable().optional()}).strict().safeParse(normalizeCarrierWebhook(req.params.tenantId,carrierCode,req.body));if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await applyCarrierDeliveryWebhook(req.params.tenantId,carrierCode,p.data)});}catch(e){return next(e);}});

deliveryRouter.post("/stores/:storeId/carrier-serviceability",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const p=z.object({pickupPostcode:z.string().regex(/^\d{6}$/),deliveryPostcode:z.string().regex(/^\d{6}$/),weight:z.number().positive().max(1000),cod:z.boolean(),declaredValue:z.number().positive().optional()}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await getShiprocketCourierOptions(req.tenant!.tenantId,p.data)});}catch(e){return next(e);}});
deliveryRouter.get("/stores/:storeId/carrier-shipments",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{return res.json({data:await listCarrierShipments(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}});
deliveryRouter.post("/stores/:storeId/deliveries/:deliveryId/carrier-shipments",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const p=z.object({carrierCode:z.string().trim().toLowerCase().min(2).max(60),packageDetails:z.object({weightKg:z.number().positive().max(1000),lengthCm:z.number().positive().max(500),widthCm:z.number().positive().max(500),heightCm:z.number().positive().max(500),pickupLocation:z.string().trim().min(2).max(100),courierId:z.number().int().positive().max(100000).nullable().default(null),ewaybill:z.string().regex(/^\d{12}$/).optional()} ).strict()}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.status(201).json({data:await createCarrierShipment(req.tenant!.tenantId,req.store!.id,req.params.deliveryId,p.data.carrierCode,req.auth!.userId,p.data.packageDetails)});}catch(e){return next(e);}});
deliveryRouter.get("/stores/:storeId/carrier-shipments/:shipmentId/delhivery-actions/:actionId/status",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const shipment=z.string().uuid().safeParse(req.params.shipmentId),action=z.string().uuid().safeParse(req.params.actionId);if(!shipment.success||!action.success)return res.status(400).json({error:"INVALID_ACTION_REFERENCE"});return res.json({data:await getDelhiveryCarrierNdrActionStatus(req.tenant!.tenantId,req.store!.id,shipment.data,action.data)});}catch(e){return next(e);}});

deliveryRouter.post("/stores/:storeId/carrier-shipments/:shipmentId/delhivery-ndr",requireAuth,resolveTenantContext,resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{const id=z.string().uuid().safeParse(req.params.shipmentId),p=z.object({action:z.enum(["reattempt","edit_details","defer_delivery"]),deferredDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),reason:z.string().trim().min(10).max(500),idempotencyKey:z.string().uuid(),name:z.string().trim().min(2).max(120).optional(),phone:z.string().trim().min(10).max(16).optional(),address:z.string().trim().min(5).max(300).optional()}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.json({data:await performDelhiveryCarrierNdrAction(req.tenant!.tenantId,req.store!.id,id.data,req.auth!.userId,p.data)});}catch(e){return next(e);}});

deliveryRouter.post("/stores/:storeId/carrier-shipments/:shipmentId/delhivery-cancel",requireAuth,resolveTenantContext,resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{const id=z.string().uuid().safeParse(req.params.shipmentId),p=z.object({reason:z.string().trim().min(10).max(500),confirmed:z.literal(true),idempotencyKey:z.string().uuid()}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.json({data:await cancelDelhiveryCarrierShipment(req.tenant!.tenantId,req.store!.id,id.data,req.auth!.userId,p.data)});}catch(e){return next(e);}});

deliveryRouter.post("/stores/:storeId/carrier-shipments/:shipmentId/delhivery-pickup",requireAuth,resolveTenantContext,resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{const id=z.string().uuid().safeParse(req.params.shipmentId);const p=z.object({pickupDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),pickupTime:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/),reason:z.string().trim().min(10).max(500),idempotencyKey:z.string().uuid()}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.json({data:await requestDelhiveryPickupForShipment(req.tenant!.tenantId,req.store!.id,id.data,req.auth!.userId,p.data)});}catch(e){return next(e);}});

deliveryRouter.post("/stores/:storeId/carrier-shipments/:shipmentId/delhivery-cancel/reconcile",requireAuth,resolveTenantContext,resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const id=z.string().uuid().safeParse(req.params.shipmentId);if(!id.success)return res.status(400).json({error:"INVALID_CARRIER_SHIPMENT_ID"});return res.json({data:await reconcileDelhiveryCarrierCancellation(req.tenant!.tenantId,req.store!.id,id.data)});}catch(e){return next(e);}});

deliveryRouter.post("/stores/:storeId/carrier-shipments/delhivery-pickups/reconcile",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const p=z.object({}).strict().safeParse(req.body??{});if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await reconcileDelhiveryPickupBatch(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}});
deliveryRouter.post("/stores/:storeId/carrier-shipments/:shipmentId/delhivery-pickup/reconcile",requireAuth,resolveTenantContext,resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const id=z.string().uuid().safeParse(req.params.shipmentId);if(!id.success)return res.status(400).json({error:"INVALID_CARRIER_SHIPMENT_ID"});return res.json({data:await reconcileDelhiveryPickupRequest(req.tenant!.tenantId,req.store!.id,id.data)});}catch(e){return next(e);}});
deliveryRouter.post("/stores/:storeId/carrier-shipments/:shipmentId/reconcile",requireAuth,resolveTenantContext,resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const p=z.string().uuid().safeParse(req.params.shipmentId);if(!p.success)return res.status(400).json({error:"INVALID_CARRIER_SHIPMENT_ID"});return res.json({data:await reconcileCarrierShipment(req.tenant!.tenantId,req.store!.id,p.data)});}catch(e){return next(e);}});
deliveryRouter.post("/stores/:storeId/carrier-shipments/:shipmentId/refresh",requireAuth,resolveTenantContext,resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{return res.json({data:await refreshCarrierTracking(req.tenant!.tenantId,req.store!.id,req.params.shipmentId)});}catch(e){return next(e);}});
deliveryRouter.get("/stores/:storeId/carrier-shipments/:shipmentId/label",requireAuth,resolveTenantContext,resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const label=await getCarrierLabel(req.tenant!.tenantId,req.store!.id,req.params.shipmentId);res.setHeader("Content-Type",label.contentType);res.setHeader("Content-Disposition",'attachment; filename="carrier-label"');res.setHeader("Cache-Control","private, no-store");return res.send(label.bytes);}catch(e){return next(e);}});
deliveryRouter.get("/stores/:storeId/carrier-shipments/:shipmentId/label/content",requireAuth,resolveTenantContext,resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const label=await getCarrierLabel(req.tenant!.tenantId,req.store!.id,req.params.shipmentId);return res.json({data:{contentType:label.contentType,base64:label.bytes.toString("base64")}});}catch(e){return next(e);}});

deliveryRouter.post("/carriers/delhivery/tenants/:tenantId/webhooks",async(req,res,next)=>{try{const tenant=z.string().uuid().safeParse(req.params.tenantId);if(!tenant.success)return res.status(400).json({error:"INVALID_TENANT_ID"});const expected=await getDelhiveryWebhookSecret(tenant.data),supplied=String(req.header("x-delhivery-webhook-token")??"");if(!expected)return res.status(401).json({error:"DELHIVERY_WEBHOOK_NOT_CONFIGURED"});const a=Buffer.from(expected),b=Buffer.from(supplied);if(a.length!==b.length||!timingSafeEqual(a,b))return res.status(401).json({error:"INVALID_DELHIVERY_WEBHOOK_TOKEN"});const p=z.object({Shipment:z.object({Status:z.union([z.string().min(1).max(80),z.object({Status:z.string().min(1).max(80),StatusDateTime:z.string().optional(),StatusLocation:z.string().optional(),Instructions:z.string().optional(),StatusType:z.string().optional()}).passthrough()]),AWB:z.string().regex(/^\d{8,20}$/),ReferenceNo:z.string().max(50).optional()}).passthrough()}).passthrough().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});const normalized=normalizeCarrierWebhook(tenant.data,"delhivery",req.body);return res.json({data:await applyCarrierDeliveryWebhook(tenant.data,"delhivery",normalized)});}catch(e){return next(e);}});

deliveryRouter.post("/stores/:storeId/carrier-credentials/delhivery/key-rotation",resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{return res.json({data:await rotateDelhiveryEncryptionKey(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}});

deliveryRouter.post("/stores/:storeId/carrier-credentials/delhivery/webhook-secret/rotate",resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{return res.json({data:await rotateDelhiveryWebhookSecret(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}});

deliveryRouter.get("/stores/:storeId/carrier-credentials/delhivery",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{return res.json({data:await getDelhiveryCredentialStatus(req.tenant!.tenantId)});}catch(e){return next(e);}});
deliveryRouter.put("/stores/:storeId/carrier-credentials/delhivery",resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{const p=z.object({apiToken:z.string().min(12).max(512),environment:z.enum(["staging","production"]),clientName:z.string().trim().min(2).max(120),sellerGstTin:z.string().trim().regex(/^[0-9]{2}[A-Za-z]{5}[0-9]{4}[A-Za-z][1-9A-Za-z]Z[0-9A-Za-z]$/)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await saveDelhiveryCredentials(req.tenant!.tenantId,req.auth!.userId,p.data)});}catch(e){return next(e);}});
deliveryRouter.post("/stores/:storeId/carrier-credentials/delhivery/test",resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{const p=z.object({apiToken:z.string().min(12).max(512),environment:z.enum(["staging","production"]),pincode:z.string().regex(/^\d{6}$/)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});const result=await testDelhiveryCredentials({apiToken:p.data.apiToken,environment:p.data.environment},p.data.pincode);return res.json({data:result});}catch(e){return next(e);}});
deliveryRouter.delete("/stores/:storeId/carrier-credentials/delhivery",resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{return res.json({data:await disableDelhiveryCredentials(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}});
deliveryRouter.post("/stores/:storeId/carrier-serviceability/delhivery",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const p=z.object({pincode:z.string().regex(/^\d{6}$/)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await checkDelhiveryPincodeServiceability(req.tenant!.tenantId,p.data.pincode)});}catch(e){return next(e);}});

deliveryRouter.get("/stores/:storeId/carrier-credentials/shiprocket",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{return res.json({data:await getShiprocketCredentialStatus(req.tenant!.tenantId)});}catch(e){return next(e);}});
deliveryRouter.put("/stores/:storeId/carrier-credentials/shiprocket",resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{const p=z.object({email:z.string().email().max(254),password:z.string().min(1).max(512),webhookSecret:z.string().min(16).max(512).optional()}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await saveShiprocketCredentials(req.tenant!.tenantId,req.auth!.userId,p.data)});}catch(e){return next(e);}});
deliveryRouter.post("/stores/:storeId/carrier-credentials/shiprocket/test",resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{const p=z.object({email:z.string().email().max(254),password:z.string().min(1).max(512)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await testShiprocketCredentials(p.data)});}catch(e){return next(e);}});

deliveryRouter.post("/stores/:storeId/carrier-credentials/shiprocket/webhook-secret/rotate",resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{const p=z.object({webhookSecret:z.string().min(16).max(512)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await rotateShiprocketWebhookSecret(req.tenant!.tenantId,req.auth!.userId,p.data.webhookSecret)});}catch(e){return next(e);}});
deliveryRouter.delete("/stores/:storeId/carrier-credentials/shiprocket",resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{return res.json({data:await disableShiprocketCredentials(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}});

deliveryRouter.get("/stores/:storeId/carrier-ndr",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const p=z.object({page:z.coerce.number().int().min(1).max(10000).default(1),perPage:z.coerce.number().int().min(1).max(100).default(50),search:z.string().trim().min(1).max(80).optional()}).strict().safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await listShiprocketNdrForStore(req.tenant!.tenantId,req.store!.id,p.data)});}catch(e){return next(e);}});
deliveryRouter.post("/stores/:storeId/carrier-shipments/:shipmentId/cancel",resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{const id=z.string().uuid().safeParse(req.params.shipmentId),p=z.object({reason:z.string().trim().min(10).max(500),confirmed:z.literal(true),idempotencyKey:z.string().uuid()}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.json({data:await cancelShiprocketCarrierShipment(req.tenant!.tenantId,req.store!.id,id.data,req.auth!.userId,p.data)});}catch(e){return next(e);}});
deliveryRouter.post("/stores/:storeId/carrier-shipments/:shipmentId/shiprocket-cancel/reconcile",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const id=z.string().uuid().safeParse(req.params.shipmentId);if(!id.success)return res.status(400).json({error:"INVALID_CARRIER_SHIPMENT_ID"});return res.json({data:await reconcileShiprocketCarrierCancellation(req.tenant!.tenantId,req.store!.id,id.data)});}catch(e){return next(e);}});
deliveryRouter.post("/stores/:storeId/carrier-shipments/shiprocket-pickups/reconcile",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const p=z.object({}).strict().safeParse(req.body??{});if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await reconcileShiprocketPickupBatch(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}});
deliveryRouter.post("/stores/:storeId/carrier-shipments/:shipmentId/shiprocket-pickup/reconcile",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const id=z.string().uuid().safeParse(req.params.shipmentId);if(!id.success)return res.status(400).json({error:"INVALID_CARRIER_SHIPMENT_ID"});return res.json({data:await reconcileShiprocketPickupRequest(req.tenant!.tenantId,req.store!.id,id.data)});}catch(e){return next(e);}});
deliveryRouter.post("/stores/:storeId/carrier-shipments/:shipmentId/ndr-action",resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{const id=z.string().uuid().safeParse(req.params.shipmentId),p=z.object({action:z.enum(["re-attempt","return"]),comments:z.string().trim().min(10).max(500),confirmReturn:z.boolean().default(false),idempotencyKey:z.string().uuid(),phone:z.string().regex(/^\+?[0-9]{8,15}$/).optional(),address1:z.string().trim().min(2).max(200).optional(),address2:z.string().trim().min(2).max(200).optional(),deferredDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
deliveryRouter.get("/stores/:storeId/carrier-shipments/:shipmentId/shiprocket-actions/:actionId/status",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const shipment=z.string().uuid().safeParse(req.params.shipmentId),action=z.string().uuid().safeParse(req.params.actionId);if(!shipment.success||!action.success)return res.status(400).json({error:"INVALID_CARRIER_ACTION_ID"});return res.json({data:await getShiprocketCarrierNdrActionStatus(req.tenant!.tenantId,req.store!.id,shipment.data,action.data)});}catch(e){return next(e);}});return res.json({data:await performShiprocketNdrAction(req.tenant!.tenantId,req.store!.id,id.data,req.auth!.userId,p.data)});}catch(e){return next(e);}});

deliveryRouter.post("/stores/:storeId/carrier-credentials/shiprocket/key-rotation",resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{const p=z.object({}).strict().safeParse(req.body??{});if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await rotateShiprocketEncryptionKey(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}});

deliveryRouter.post("/stores/:storeId/carrier-settlements/shiprocket/import",resolveStoreContext,requireStorePermission("delivery.manage"),requireRecentMfa,async(req,res,next)=>{try{const p=z.object({from:z.string().date(),to:z.string().date(),page:z.number().int().min(1).max(10000).default(1),perPage:z.number().int().min(1).max(100).default(50)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});if(p.data.from>p.data.to)return res.status(400).json({error:"STATEMENT_DATE_RANGE_INVALID"});return res.status(201).json({data:await importShiprocketCarrierStatement(req.tenant!.tenantId,req.store!.id,req.auth!.userId,p.data)});}catch(e){return next(e);}});
deliveryRouter.get("/stores/:storeId/carrier-settlements/shiprocket/discrepancies",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{return res.json({data:await getShiprocketCarrierDiscrepancies(req.tenant!.tenantId)});}catch(e){return next(e);}});
deliveryRouter.get("/stores/:storeId/carrier-settlements/:batchId",resolveStoreContext,requireStorePermission("delivery.manage"),async(req,res,next)=>{try{const id=z.string().uuid().safeParse(req.params.batchId);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await getShiprocketCarrierStatementBatch(req.tenant!.tenantId,req.store!.id,id.data)});}catch(e){return next(e);}});
deliveryRouter.post("/stores/:storeId/carrier-settlements/entries/:entryId/resolve",resolveStoreContext,requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{try{const id=z.string().uuid().safeParse(req.params.entryId),p=z.object({shipmentId:z.string().uuid(),reason:z.string().trim().min(10).max(500),evidenceReference:z.string().trim().min(2).max(180)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.json({data:await resolveShiprocketCarrierSettlementEntry(req.tenant!.tenantId,req.store!.id,req.auth!.userId,id.data,p.data)});}catch(e){return next(e);}});
deliveryRouter.post("/stores/:storeId/carrier-settlements/entries/:entryId/post",resolveStoreContext,requireTenantPermission("finance.journal.manage"),requireRecentMfa,async(req,res,next)=>{try{const id=z.string().uuid().safeParse(req.params.entryId),p=z.object({debitAccountCode:z.string().trim().min(2).max(24),creditAccountCode:z.string().trim().min(2).max(24),reason:z.string().trim().min(10).max(500),evidenceReference:z.string().trim().min(2).max(180)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.status(201).json({data:await postShiprocketCarrierSettlementEntry(req.tenant!.tenantId,req.store!.id,req.auth!.userId,id.data,p.data)});}catch(e){return next(e);}});

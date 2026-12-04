import {Router} from "express";
import {createHmac,timingSafeEqual} from "node:crypto";
import {z} from "zod";
import {requireAuth} from "../auth/middleware.js";
import {createMarketplaceCart,addMarketplaceCartLine,removeMarketplaceCartLine,createMarketplaceOrder,listMarketplaceOrders,getMarketplaceOrder,requestMarketplaceCancellation} from "./service.js";
import {createMarketplaceDeliveryConsolidation,getMarketplaceDeliveryConsolidation,dispatchMarketplaceDeliveryRun,cancelMarketplaceDeliveryRun,refreshMarketplaceDeliveryRoute,reconcileMarketplaceDeliveryRun,applyMarketplaceCarrierWebhook} from "./parent-delivery-service.js";
import {getMarketplaceParentDisputes} from "./parent-dispute-service.js";
import {createMarketplacePickupConsolidation,getMarketplacePickupConsolidation,cancelMarketplacePickupConsolidation} from "./parent-pickup-service.js";
import {getMarketplacePickupAvailability} from "../commerce/store-pickup-availability-service.js";

export const marketplaceRouter=Router();
const profile=z.object({displayName:z.string().trim().min(2).max(180),
 email:z.string().email().nullable().optional(),phone:z.string().trim().min(7).max(32).nullable().optional()});
const address=z.object({recipientName:z.string().trim().min(2).max(180),phone:z.string().trim().min(7).max(32),
 line1:z.string().trim().min(3).max(180),line2:z.string().max(180).nullable().optional(),
 locality:z.string().max(120).nullable().optional(),city:z.string().trim().min(2).max(100),
 district:z.string().max(100).nullable().optional(),stateCode:z.string().length(2),
 postalCode:z.string().trim().min(4).max(12),countryCode:z.string().length(2).default("IN"),
 latitude:z.number().min(-90).max(90).nullable().optional(),longitude:z.number().min(-180).max(180).nullable().optional()
}).refine(v=>(v.latitude==null)===(v.longitude==null),{message:"Latitude and longitude must be supplied together"});


marketplaceRouter.post("/marketplace/carriers/:carrierCode/webhooks",async(req,res,next)=>{
 try{
  const raw=(req as typeof req & {rawBody?:Buffer}).rawBody;if(!raw)return res.status(400).json({error:"RAW_WEBHOOK_BODY_REQUIRED"});
  const carrierCode=req.params.carrierCode,sig=String(req.header("x-carrier-signature")??"").replace(/^sha256=/,"");
  if(!/^[A-Za-z0-9_-]{2,60}$/.test(carrierCode)||["__proto__","prototype","constructor"].includes(carrierCode)||!/^[a-f0-9]{64}$/i.test(sig))return res.status(401).json({error:"INVALID_MARKETPLACE_CARRIER_SIGNATURE"});
  let secrets:any={},configs:any={};try{secrets=JSON.parse(process.env.MARKETPLACE_MULTI_PICKUP_CARRIER_WEBHOOK_SECRETS_JSON??"{}");configs=JSON.parse(process.env.MARKETPLACE_MULTI_PICKUP_CARRIERS_JSON??"{}");}catch{return res.status(503).json({error:"MARKETPLACE_CARRIER_WEBHOOK_CONFIGURATION_INVALID"});}
  const secret=secrets[carrierCode];if(typeof secret!=="string"||!secret)return res.status(401).json({error:"MARKETPLACE_CARRIER_WEBHOOK_NOT_CONFIGURED"});
  const expected=createHmac("sha256",secret).update(raw).digest(),given=Buffer.from(sig,"hex");if(expected.length!==given.length||!timingSafeEqual(expected,given))return res.status(401).json({error:"INVALID_MARKETPLACE_CARRIER_SIGNATURE"});
  const map=configs[carrierCode]?.webhookFieldMap??{},field=(name:string,fallback:string)=>{const key=map[name]??fallback;return String(key).split(".").reduce((v:any,k:string)=>v&&typeof v==="object"?v[k]:undefined,req.body);};
  const rawField=(name:string,fallback:string)=>{const key=map[name]??fallback;return String(key).split(".").reduce((v:any,k:string)=>v&&typeof v==="object"?v[k]:undefined,req.body);};
  const parsed=z.object({runId:z.string().uuid(),userId:z.string().uuid(),eventId:z.string().min(1).max(180),trackingCode:z.string().min(1).max(100),providerRunId:z.string().max(180).nullable().optional(),status:z.string().min(1).max(80),pickupReference:z.string().uuid().nullable().optional(),note:z.string().max(500).nullable().optional(),occurredAt:z.string().datetime().nullable().optional(),location:z.object({latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180),capturedAt:z.string().datetime().nullable().optional()}).strict().nullable().optional()}).strict().safeParse({
   runId:field("runId","reference"),userId:field("userId","ownerUserId"),eventId:field("eventId","eventId"),trackingCode:field("trackingCode","trackingCode"),providerRunId:field("providerRunId","shipmentId")||null,status:field("status","status"),pickupReference:field("pickupReference","pickupReference")||null,note:field("note","note")||null,occurredAt:field("occurredAt","occurredAt")||null,location:rawField("location","location")??null
  });
  if(!parsed.success)return res.status(400).json({error:"INVALID_MARKETPLACE_CARRIER_WEBHOOK",details:parsed.error.flatten()});
  return res.json({data:await applyMarketplaceCarrierWebhook(carrierCode,parsed.data)});
 }catch(error){return next(error);}
});

marketplaceRouter.use(requireAuth);
marketplaceRouter.post("/marketplace/carts",async(req,res,next)=>{
 try{const p=z.object({tenantSlug:z.string().trim().min(1).max(80),storeId:z.string().uuid(),profile}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.status(201).json({data:await createMarketplaceCart(req.auth!.userId,p.data.tenantSlug,p.data.storeId,p.data.profile)});}catch(e){return next(e);}
});
marketplaceRouter.post("/marketplace/carts/:cartId/lines",async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.cartId),p=z.object({tenantSlug:z.string().trim().min(1).max(80),variantId:z.string().uuid(),quantity:z.string().regex(/^[0-9]{1,9}([.][0-9]{1,3})?$/)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.status(201).json({data:await addMarketplaceCartLine(req.auth!.userId,p.data.tenantSlug,id.data,p.data.variantId,p.data.quantity)});}catch(e){return next(e);}
});
marketplaceRouter.post("/marketplace/carts/:cartId/lines/:lineId/remove",async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.cartId),line=z.string().uuid().safeParse(req.params.lineId),p=z.object({tenantSlug:z.string().trim().min(1).max(80)}).strict().safeParse(req.body);if(!id.success||!line.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await removeMarketplaceCartLine(req.auth!.userId,p.data.tenantSlug,id.data,line.data)});}catch(e){return next(e);}
});

marketplaceRouter.post("/marketplace/orders",async(req,res,next)=>{
 try{
  const p=z.object({idempotencyKey:z.string().min(12).max(120),
   paymentMethod:z.enum(["cash_on_delivery","online"]).default("cash_on_delivery"),
   providerCode:z.string().trim().min(2).max(60).nullable().optional(),
   fulfilmentMethod:z.enum(["delivery","pickup"]).default("delivery"),
   settlementCurrencyCode:z.string().length(3).optional(),
   carts:z.array(z.object({tenantSlug:z.string().trim().min(1).max(80),cartId:z.string().uuid(),
    customerNote:z.string().max(500).nullable().optional(),deliverySlotId:z.string().uuid().nullable().optional()})).min(2).max(10),
   address:address.nullable().optional(),profile}).safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const result=await createMarketplaceOrder(req.auth!.userId,p.data);
  return res.status(result.replayed?200:201).json({data:result});
 }catch(e){return next(e);}
});
marketplaceRouter.get("/marketplace/orders",async(req,res,next)=>{
 try{return res.json({data:await listMarketplaceOrders(req.auth!.userId)});}catch(e){return next(e);}
});
marketplaceRouter.get("/marketplace/orders/:parentOrderId/disputes",async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.parentOrderId);if(!id.success)return res.status(400).json({error:"INVALID_MARKETPLACE_ORDER_ID"});
  return res.json({data:await getMarketplaceParentDisputes(req.auth!.userId,id.data)});
 }catch(e){return next(e);}
});
marketplaceRouter.get("/marketplace/orders/:parentOrderId",async(req,res,next)=>{
 try{
  const p=z.string().uuid().safeParse(req.params.parentOrderId);
  if(!p.success)return res.status(400).json({error:"INVALID_MARKETPLACE_ORDER_ID"});
  return res.json({data:await getMarketplaceOrder(req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});

marketplaceRouter.post("/marketplace/orders/:parentOrderId/cancellations",async(req,res,next)=>{
 try{const p=z.object({idempotencyKey:z.string().min(12).max(120),reason:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.status(202).json({data:await requestMarketplaceCancellation(req.auth!.userId,req.params.parentOrderId,p.data)});}catch(e){return next(e);}
});

marketplaceRouter.post("/marketplace/orders/:parentOrderId/pickup-consolidation",async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.parentOrderId),p=z.object({idempotencyKey:z.string().trim().min(12).max(180),slots:z.array(z.object({childOrderId:z.string().uuid(),slotStartsAt:z.string().datetime(),slotEndsAt:z.string().datetime()}).strict()).min(2).max(12),startLocation:z.object({latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180)}).strict().optional()}).strict().safeParse(req.body);
 if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
 return res.status(201).json({data:await createMarketplacePickupConsolidation(req.auth!.userId,id.data,p.data.idempotencyKey,p.data.slots,p.data.startLocation)});
 }catch(e){return next(e);}
});
marketplaceRouter.post("/marketplace/orders/:parentOrderId/pickup-consolidation/cancel",async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.parentOrderId);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await cancelMarketplacePickupConsolidation(req.auth!.userId,id.data)});}catch(e){return next(e);}
});
marketplaceRouter.get("/marketplace/orders/:parentOrderId/pickup-availability",async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.parentOrderId);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await getMarketplacePickupAvailability(req.auth!.userId,id.data)});}catch(e){return next(e);}
});
marketplaceRouter.get("/marketplace/orders/:parentOrderId/pickup-consolidation",async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.parentOrderId);if(!id.success)return res.status(400).json({error:"VALIDATION_ERROR"});return res.json({data:await getMarketplacePickupConsolidation(req.auth!.userId,id.data)});}catch(e){return next(e);}
});
marketplaceRouter.post("/marketplace/orders/:parentOrderId/delivery-consolidation",async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.parentOrderId),p=z.object({idempotencyKey:z.string().trim().min(12).max(120)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  const result=await createMarketplaceDeliveryConsolidation(req.auth!.userId,id.data,p.data.idempotencyKey);
  return res.status(result.replayed?200:201).json({data:result});
 }catch(e){return next(e);}
});
marketplaceRouter.get("/marketplace/orders/:parentOrderId/delivery-consolidation",async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.parentOrderId);if(!id.success)return res.status(400).json({error:"INVALID_MARKETPLACE_ORDER_ID"});
  return res.json({data:await getMarketplaceDeliveryConsolidation(req.auth!.userId,id.data)});
 }catch(e){return next(e);}
});

marketplaceRouter.post("/marketplace/orders/:parentOrderId/delivery-consolidation/dispatch",async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.parentOrderId),p=z.object({carrierCode:z.string().trim().min(2).max(60)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  return res.json({data:await dispatchMarketplaceDeliveryRun(req.auth!.userId,id.data,p.data.carrierCode)});
 }catch(e){return next(e);}
});

marketplaceRouter.post("/marketplace/orders/:parentOrderId/delivery-consolidation/route-refresh",async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.parentOrderId);if(!id.success)return res.status(400).json({error:"INVALID_MARKETPLACE_ORDER_ID"});return res.json({data:await refreshMarketplaceDeliveryRoute(req.auth!.userId,id.data)});}catch(e){return next(e);}
});
marketplaceRouter.post("/marketplace/orders/:parentOrderId/delivery-consolidation/cancel",async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.parentOrderId),p=z.object({reason:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});return res.json({data:await cancelMarketplaceDeliveryRun(req.auth!.userId,id.data,p.data.reason)});}catch(e){return next(e);}
});
marketplaceRouter.post("/marketplace/orders/:parentOrderId/delivery-consolidation/reconcile",async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.parentOrderId);if(!id.success)return res.status(400).json({error:"INVALID_MARKETPLACE_ORDER_ID"});
  return res.json({data:await reconcileMarketplaceDeliveryRun(req.auth!.userId,id.data)});
 }catch(e){return next(e);}
});

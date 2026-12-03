import {Router} from "express";
import {z} from "zod";
import {requireAuth} from "../auth/middleware.js";
import {createMarketplaceCart,addMarketplaceCartLine,removeMarketplaceCartLine,createMarketplaceOrder,listMarketplaceOrders,getMarketplaceOrder,requestMarketplaceCancellation} from "./service.js";
import {createMarketplaceDeliveryConsolidation,getMarketplaceDeliveryConsolidation,dispatchMarketplaceDeliveryRun,reconcileMarketplaceDeliveryRun} from "./parent-delivery-service.js";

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

marketplaceRouter.post("/marketplace/orders/:parentOrderId/delivery-consolidation/reconcile",async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.parentOrderId);if(!id.success)return res.status(400).json({error:"INVALID_MARKETPLACE_ORDER_ID"});
  return res.json({data:await reconcileMarketplaceDeliveryRun(req.auth!.userId,id.data)});
 }catch(e){return next(e);}
});

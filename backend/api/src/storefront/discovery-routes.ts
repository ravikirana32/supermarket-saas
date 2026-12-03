import {Router} from "express";
import {z} from "zod";
import {requireAuth} from "../auth/middleware.js";
import {resolveTenantContext} from "../tenancy/context.js";
import {resolveStoreContext} from "../stores/middleware.js";
import {requireStorePermission} from "../stores/authorization.js";
import {rateLimit} from "../security/rate-limit.js";
import {getDiscoveryProfile,upsertDiscoveryProfile} from "./discovery-service.js";
import {getDiscoveryAnalytics,listMarketplaceStores,getMarketplaceStore} from "./discovery-index-service.js";

export const discoveryRouter=Router();
const queryFlag=z.enum(["true","false"]).transform(v=>v==="true").default(false);
const profileSchema=z.object({
 showInMarketplace:z.boolean().default(true),acceptingOrders:z.boolean().default(true),featured:z.boolean().default(false),
 categoryCodes:z.array(z.string().trim().min(1).max(40)).max(20).default([]),
 serviceCities:z.array(z.string().trim().min(2).max(100)).max(100).default([]),
 servicePostalCodes:z.array(z.string().trim().min(4).max(12)).max(500).default([]),
 deliveryRadiusKm:z.number().min(0).max(250).nullable().optional(),
 pickupInstructions:z.string().max(1000).nullable().optional(),
 deliveryInstructions:z.string().max(1000).nullable().optional()
}).strict();
discoveryRouter.get("/stores/:storeId/discovery",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.discovery.manage"),async(req,res,next)=>{
 try{return res.json({data:await getDiscoveryProfile(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}
});
discoveryRouter.put("/stores/:storeId/discovery",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.discovery.manage"),async(req,res,next)=>{
 try{const p=profileSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await upsertDiscoveryProfile(req.tenant!.tenantId,req.store!.id,p.data)});}catch(e){return next(e);}
});
discoveryRouter.get("/public/marketplace/stores",rateLimit({windowMs:60_000,max:60}),async(req,res,next)=>{
 try{
  const p=z.object({
   search:z.string().trim().max(120).optional(),city:z.string().trim().min(2).max(100).optional(),
   stateCode:z.string().trim().length(2).optional(),postalCode:z.string().trim().min(4).max(12).optional(),
   storeType:z.enum(["supermarket","convenience","dark_store"]).optional(),
   category:z.string().trim().max(40).optional(),fulfilment:z.enum(["delivery","pickup"]).optional(),
   latitude:z.coerce.number().min(-90).max(90).optional(),longitude:z.coerce.number().min(-180).max(180).optional(),
   radiusKm:z.coerce.number().min(0.1).max(250).optional(),openNow:queryFlag,
   featured:queryFlag,limit:z.coerce.number().int().min(1).max(50).default(20),
   offset:z.coerce.number().int().min(0).max(10000).default(0)
  }).refine(v=>(v.latitude===undefined)===(v.longitude===undefined),{message:"Latitude and longitude must be supplied together"}).refine(v=>v.radiusKm===undefined||v.latitude!==undefined,{message:"Radius search requires latitude and longitude"})
    .safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listMarketplaceStores(p.data)});
 }catch(e){return next(e);}
});
discoveryRouter.get("/public/marketplace/stores/:tenantSlug/:storeSlug/:storeCode",rateLimit({windowMs:60_000,max:120}),async(req,res,next)=>{
 try{return res.json({data:await getMarketplaceStore(req.params.tenantSlug,req.params.storeSlug,req.params.storeCode)});}catch(e){return next(e);}
});


discoveryRouter.get("/stores/:storeId/discovery/analytics",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.discovery.manage"),async(req,res,next)=>{
 try{return res.json({data:await getDiscoveryAnalytics(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}
});

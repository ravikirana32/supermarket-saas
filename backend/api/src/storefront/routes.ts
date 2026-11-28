import {Router} from "express";
import {z} from "zod";
import {requireAuth} from "../auth/middleware.js";
import {resolveTenantContext} from "../tenancy/context.js";
import {resolveStoreContext} from "../stores/middleware.js";
import {requireStorePermission} from "../stores/authorization.js";
import {rateLimit} from "../security/rate-limit.js";
import {upsertStorefront,getStorefrontSettings,setStorefrontStatus,getPublicStorefront,listPublicCategories,listPublicProducts,getPublicProduct} from "./service.js";

export const storefrontRouter=Router();
const configSchema=z.object({
 slug:z.string().trim().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
 displayName:z.string().trim().min(2).max(180),tagline:z.string().max(240).nullable().optional(),
 description:z.string().max(5000).nullable().optional(),primaryColor:z.string().regex(/^#[0-9A-Fa-f]{6}$/),
 accentColor:z.string().regex(/^#[0-9A-Fa-f]{6}$/),supportEmail:z.string().email().nullable().optional(),
 supportPhone:z.string().max(32).nullable().optional(),deliveryEnabled:z.boolean(),pickupEnabled:z.boolean(),
 minimumOrderMinor:z.string().regex(/^\d{1,14}$/),seoTitle:z.string().max(180).nullable().optional(),
 seoDescription:z.string().max(320).nullable().optional()
}).strict();

storefrontRouter.get("/stores/:storeId/storefront",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.manage"),async(req,res,next)=>{
 try{return res.json({data:await getStorefrontSettings(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}
});
storefrontRouter.put("/stores/:storeId/storefront",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.manage"),async(req,res,next)=>{
 try{const p=configSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await upsertStorefront(req.tenant!.tenantId,req.store!.id,p.data)});}catch(e){return next(e);}
});
storefrontRouter.post("/stores/:storeId/storefront/status",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.publish"),async(req,res,next)=>{
 try{const p=z.object({status:z.enum(["published","draft","suspended"])}).safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await setStorefrontStatus(req.tenant!.tenantId,req.store!.id,p.data.status)});}catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode",rateLimit({windowMs:60_000,max:120}),async(req,res,next)=>{
 try{return res.json({data:await getPublicStorefront(req.params.tenantSlug,req.params.storeSlug,req.params.storeCode)});}catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/categories",rateLimit({windowMs:60_000,max:120}),async(req,res,next)=>{
 try{return res.json({data:await listPublicCategories(req.params.tenantSlug,req.params.storeSlug,req.params.storeCode)});}catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/products",rateLimit({windowMs:60_000,max:120}),async(req,res,next)=>{
 try{const p=z.object({search:z.string().trim().max(120).optional(),categoryId:z.string().uuid().optional(),
 limit:z.coerce.number().int().min(1).max(50).default(24),offset:z.coerce.number().int().min(0).default(0)}).safeParse(req.query);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await listPublicProducts(req.params.tenantSlug,req.params.storeSlug,req.params.storeCode,p.data)});}catch(e){return next(e);}
});
storefrontRouter.get("/public/storefront/:tenantSlug/:storeSlug/:storeCode/products/:variantId",rateLimit({windowMs:60_000,max:120}),async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.variantId);if(!id.success)return res.status(400).json({error:"INVALID_VARIANT_ID"});
 return res.json({data:await getPublicProduct(req.params.tenantSlug,req.params.storeSlug,req.params.storeCode,id.data)});}catch(e){return next(e);}
});

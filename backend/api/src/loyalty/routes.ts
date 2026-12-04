import {Router} from "express";
import {z} from "zod";
import {requireAuth,requireRecentMfa} from "../auth/middleware.js";
import {resolveTenantContext} from "../tenancy/context.js";
import {requireTenantPermission} from "../tenancy/authorization.js";
import {resolveStoreContext} from "../stores/middleware.js";
import {requireStorePermission} from "../stores/authorization.js";
import {transferCustomerLoyaltyPoints,adjustCustomerLoyalty,applyCustomerReferralCode,getCustomerLoyalty,getCustomerLoyaltyWallet,getCustomerLoyaltyRedemptionQuote,getCustomerRetentionAnalytics,getLoyaltyCampaignAnalytics,getLoyaltyProgram,getOrCreateCustomerReferralCode,listLoyaltyCampaigns,previewLoyaltyCampaignAudience,upsertLoyaltyCampaign,upsertLoyaltyProgram} from "./service.js";
export const loyaltyRouter=Router();

const programSchema=z.object({
 name:z.string().trim().min(2).max(120),
 pointsPerUnit:z.number().int().min(1).max(100000),
 spendUnitMinor:z.string().regex(/^[1-9][0-9]{0,13}$/),
 minimumRedemptionPoints:z.number().int().min(1).max(100000000),
 maximumRedemptionPoints:z.number().int().min(1).max(100000000),
 active:z.boolean(),referralActive:z.boolean().default(false),referralBonusPoints:z.number().int().min(1).max(1000000).default(100),
 referralMaxInvitesPerCustomer:z.number().int().min(1).max(1000).default(25),
 referralMaxRewardsPerCustomer:z.number().int().min(1).max(1000).default(10),
 referralMinimumOrderMinor:z.string().regex(/^(0|[1-9][0-9]{0,13})$/).default("0"),
 redemptionValueMinorPerPoint:z.string().regex(/^[1-9][0-9]{0,8}$/).default("1"),
 pointsExpireDays:z.number().int().min(1).max(3650).nullable().default(365)
}).strict().refine(v=>v.maximumRedemptionPoints>=v.minimumRedemptionPoints,{path:["maximumRedemptionPoints"],message:"Maximum redemption must be at least the minimum"});


const campaignSchema=z.object({
 name:z.string().trim().min(2).max(120),description:z.string().trim().max(500).nullable().optional(),
 status:z.enum(["draft","active","paused","ended"]),
 audienceSegment:z.enum(["all","new_customer","repeat_customer","dormant_customer","high_value_customer"]),
 startsAt:z.string().datetime({offset:true}),endsAt:z.string().datetime({offset:true}),
 minimumOrderMinor:z.string().regex(/^(0|[1-9][0-9]{0,13})$/),
 minimumLifetimeSpendMinor:z.string().regex(/^(0|[1-9][0-9]{0,13})$/),
 inactivityDays:z.number().int().min(1).max(3650),
 pointsMultiplierBps:z.number().int().min(10000).max(1000000),
 bonusPoints:z.string().regex(/^(0|[1-9][0-9]{0,11})$/),
 priority:z.number().int().min(1).max(10000),
 maxTotalAwards:z.string().regex(/^[1-9][0-9]{0,11}$/).nullable().optional(),
 maxAwardsPerCustomer:z.number().int().min(1).max(100000)
}).strict().refine(v=>new Date(v.endsAt)>new Date(v.startsAt),{path:["endsAt"],message:"Campaign end must be after start"});

loyaltyRouter.get("/stores/:storeId/loyalty/program",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.manage"),async(req,res,next)=>{
 try{return res.json({data:await getLoyaltyProgram(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}
});
loyaltyRouter.put("/stores/:storeId/loyalty/program",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.manage"),async(req,res,next)=>{
 try{const p=programSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await upsertLoyaltyProgram(req.tenant!.tenantId,req.store!.id,p.data)});}catch(e){return next(e);}
});
loyaltyRouter.get("/commerce/customer/loyalty/wallet",requireAuth,resolveTenantContext,
 requireTenantPermission("commerce.customer.profile.manage"),async(req,res,next)=>{
 try{return res.json({data:await getCustomerLoyaltyWallet(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}
});
loyaltyRouter.post("/commerce/customer/loyalty/transfers",requireAuth,resolveTenantContext,
 requireTenantPermission("commerce.customer.profile.manage"),async(req,res,next)=>{
 try{
  const p=z.object({sourceStoreId:z.string().uuid(),targetStoreId:z.string().uuid(),points:z.string().regex(/^[1-9][0-9]{0,11}$/),idempotencyKey:z.string().trim().min(12).max(180)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const result=await transferCustomerLoyaltyPoints(req.tenant!.tenantId,req.auth!.userId,p.data);
  return res.status(result.replayed?200:201).json({data:result});
 }catch(e){return next(e);}
});
loyaltyRouter.get("/commerce/customer/loyalty",requireAuth,resolveTenantContext,
 requireTenantPermission("commerce.customer.profile.manage"),async(req,res,next)=>{
 try{const p=z.object({storeId:z.string().uuid()}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await getCustomerLoyalty(req.tenant!.tenantId,req.auth!.userId,p.data.storeId)});}catch(e){return next(e);}
});
loyaltyRouter.get("/commerce/customer/loyalty/redemption-quote",requireAuth,resolveTenantContext,
 requireTenantPermission("commerce.customer.profile.manage"),async(req,res,next)=>{
 try{const p=z.object({storeId:z.string().uuid(),points:z.string().regex(/^[1-9][0-9]{0,11}$/)}).safeParse(req.query);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await getCustomerLoyaltyRedemptionQuote(req.tenant!.tenantId,req.auth!.userId,p.data.storeId,p.data.points)});
 }catch(e){return next(e);}
});
loyaltyRouter.get("/commerce/customer/loyalty/referral",requireAuth,resolveTenantContext,
 requireTenantPermission("commerce.customer.profile.manage"),async(req,res,next)=>{
 try{const p=z.object({storeId:z.string().uuid()}).safeParse(req.query);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await getOrCreateCustomerReferralCode(req.tenant!.tenantId,req.auth!.userId,p.data.storeId)});}catch(e){return next(e);}
});
loyaltyRouter.post("/commerce/customer/loyalty/referral/apply",requireAuth,resolveTenantContext,
 requireTenantPermission("commerce.customer.profile.manage"),async(req,res,next)=>{
 try{const p=z.object({storeId:z.string().uuid(),code:z.string().trim().min(5).max(24)}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.status(201).json({data:await applyCustomerReferralCode(req.tenant!.tenantId,req.auth!.userId,p.data.storeId,p.data.code)});}catch(e){return next(e);}
});
loyaltyRouter.post("/stores/:storeId/loyalty/customers/:customerId/adjustments",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.manage"),requireRecentMfa,async(req,res,next)=>{
 try{
  const p=z.object({pointsDelta:z.number().int().min(-1000000).max(1000000).refine(v=>v!==0),note:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);
  const customerId=z.string().uuid().safeParse(req.params.customerId);
  if(!p.success||!customerId.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await adjustCustomerLoyalty(req.tenant!.tenantId,req.store!.id,customerId.data,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});



loyaltyRouter.get("/stores/:storeId/loyalty/campaigns",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.manage"),async(req,res,next)=>{
 try{return res.json({data:await listLoyaltyCampaigns(req.tenant!.tenantId,req.store!.id)});}catch(e){return next(e);}
});
loyaltyRouter.post("/stores/:storeId/loyalty/campaigns/audience-preview",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.manage"),async(req,res,next)=>{
 try{
  const p=z.object({audienceSegment:campaignSchema.shape.audienceSegment,
   minimumLifetimeSpendMinor:campaignSchema.shape.minimumLifetimeSpendMinor,inactivityDays:campaignSchema.shape.inactivityDays}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await previewLoyaltyCampaignAudience(req.tenant!.tenantId,req.store!.id,p.data)});
 }catch(e){return next(e);}
});
loyaltyRouter.post("/stores/:storeId/loyalty/campaigns",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=campaignSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.status(201).json({data:await upsertLoyaltyCampaign(req.tenant!.tenantId,req.store!.id,req.auth!.userId,null,p.data)});
 }catch(e){return next(e);}
});
loyaltyRouter.put("/stores/:storeId/loyalty/campaigns/:campaignId",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.manage"),requireRecentMfa,async(req,res,next)=>{
 try{const p=campaignSchema.safeParse(req.body),id=z.string().uuid().safeParse(req.params.campaignId);
  if(!p.success||!id.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await upsertLoyaltyCampaign(req.tenant!.tenantId,req.store!.id,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});


loyaltyRouter.get("/stores/:storeId/loyalty/retention-analytics",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.manage"),async(req,res,next)=>{
 try{
  const p=z.object({from:z.string().datetime({offset:true}),to:z.string().datetime({offset:true})}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const from=new Date(p.data.from),to=new Date(p.data.to);
  if(to<=from||to.getTime()-from.getTime()>366*86400000)return res.status(400).json({error:"INVALID_ANALYTICS_RANGE"});
  return res.json({data:await getCustomerRetentionAnalytics(req.tenant!.tenantId,req.store!.id,from.toISOString(),to.toISOString())});
 }catch(e){return next(e);}
});
loyaltyRouter.get("/stores/:storeId/loyalty/analytics",requireAuth,resolveTenantContext,resolveStoreContext,
 requireStorePermission("storefront.manage"),async(req,res,next)=>{
 try{
  const p=z.object({from:z.string().datetime({offset:true}),to:z.string().datetime({offset:true})}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const from=new Date(p.data.from),to=new Date(p.data.to);
  if(to<=from||to.getTime()-from.getTime()>366*86400000)
   return res.status(400).json({error:"INVALID_ANALYTICS_RANGE",message:"Select a positive range of at most 366 days."});
  return res.json({data:await getLoyaltyCampaignAnalytics(req.tenant!.tenantId,req.store!.id,from.toISOString(),to.toISOString())});
 }catch(e){return next(e);}
});

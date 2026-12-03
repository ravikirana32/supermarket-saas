import {Router} from "express";
import {QueryTypes} from "sequelize";
import {sequelize} from "../db/index.js";
import {rateLimit} from "../security/rate-limit.js";
import {confirmNotificationContactVerification,listVerifiedNotificationContacts,requestNotificationContactVerification,revokeNotificationContactFallback} from "../notifications/customer-contact-verification-service.js";
import {z} from "zod";
import {requireAuth} from "../auth/middleware.js";
import {resolveTenantContext,withTenantTransaction} from "../tenancy/context.js";
import {requireTenantPermission} from "../tenancy/authorization.js";
import {readProfile,updateProfile,listAddresses,createAddress,updateAddress,deleteAddress,getPreferences,updatePreferences,recordConsent,listConsents,requestPrivacyAction,exportCustomerData,listCustomerPrivacyRequests,completePrivacyExportRequest} from "./customer-service.js";

export const customerRouter=Router();
customerRouter.use("/commerce/customer",requireAuth,resolveTenantContext,requireTenantPermission("commerce.customer.profile.manage"));
customerRouter.get("/commerce/customer/profile",async(req,res,next)=>{try{return res.json({data:await readProfile(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}});
const contactRequestLimiter=rateLimit({windowMs:60*60_000,max:5,key:req=>`${req.ip??"unknown"}:${req.auth?.userId??"anonymous"}:contact-verify`});
const contactConfirmLimiter=rateLimit({windowMs:15*60_000,max:12,key:req=>`${req.ip??"unknown"}:${req.auth?.userId??"anonymous"}:contact-confirm`});
customerRouter.get("/commerce/customer/notification-contacts",requireTenantPermission("commerce.customer.notification_contact.manage"),async(req,res,next)=>{try{return res.json({data:await listVerifiedNotificationContacts(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}});
customerRouter.post("/commerce/customer/notification-contacts/verification",requireTenantPermission("commerce.customer.notification_contact.manage"),contactRequestLimiter,async(req,res,next)=>{
 try{const p=z.discriminatedUnion("channel",[
  z.object({channel:z.literal("email"),destination:z.string().email().max(320)}),
  z.object({channel:z.literal("sms"),destination:z.string().regex(/^\+[1-9]\d{7,14}$/)})
 ]).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.status(202).json({data:await requestNotificationContactVerification(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
customerRouter.post("/commerce/customer/notification-contacts/verification/confirm",requireTenantPermission("commerce.customer.notification_contact.manage"),contactConfirmLimiter,async(req,res,next)=>{
 try{const p=z.object({challengeId:z.string().uuid(),code:z.string().regex(/^\d{6}$/),allowTransactionalFallback:z.literal(true)}).safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 const result=await confirmNotificationContactVerification(req.tenant!.tenantId,req.auth!.userId,p.data);
 return res.status(result.verified?200:400).json({data:result,error:result.verified?undefined:"INVALID_VERIFICATION_CODE"});
 }catch(e){return next(e);}
});
customerRouter.delete("/commerce/customer/notification-contacts/:contactId/fallback",requireTenantPermission("commerce.customer.notification_contact.manage"),async(req,res,next)=>{
 try{const p=z.string().uuid().safeParse(req.params.contactId);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 return res.json({data:await revokeNotificationContactFallback(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
customerRouter.patch("/commerce/customer/profile",async(req,res,next)=>{
 try{const p=z.object({displayName:z.string().trim().min(2).max(180),phone:z.string().trim().min(7).max(32).nullable().optional()}).safeParse(req.body);
 if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 return res.json({data:await updateProfile(req.tenant!.tenantId,req.auth!.userId,p.data)});}catch(e){return next(e);}
});
customerRouter.get("/commerce/customer/addresses",async(req,res,next)=>{try{return res.json({data:await listAddresses(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}});
const address=z.object({label:z.string().trim().min(1).max(60).default("Home"),recipientName:z.string().trim().min(2).max(180),phone:z.string().trim().min(7).max(32),line1:z.string().trim().min(3).max(180),line2:z.string().max(180).nullable().optional(),locality:z.string().max(120).nullable().optional(),city:z.string().trim().min(2).max(100),district:z.string().max(100).nullable().optional(),stateCode:z.string().length(2),postalCode:z.string().trim().min(4).max(12),countryCode:z.string().length(2).default("IN"),isDefault:z.boolean().default(false)});
customerRouter.post("/commerce/customer/addresses",async(req,res,next)=>{try{const p=address.safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.status(201).json({data:await createAddress(req.tenant!.tenantId,req.auth!.userId,p.data)});}catch(e){return next(e);}});
customerRouter.patch("/commerce/customer/addresses/:addressId",async(req,res,next)=>{try{const p=address.safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await updateAddress(req.tenant!.tenantId,req.auth!.userId,req.params.addressId,p.data)});}catch(e){return next(e);}});
customerRouter.delete("/commerce/customer/addresses/:addressId",async(req,res,next)=>{try{return res.json({data:await deleteAddress(req.tenant!.tenantId,req.auth!.userId,req.params.addressId)});}catch(e){return next(e);}});
customerRouter.get("/commerce/customer/preferences",async(req,res,next)=>{try{return res.json({data:await getPreferences(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}});
customerRouter.put("/commerce/customer/preferences",async(req,res,next)=>{try{const p=z.object({orderUpdates:z.boolean(),promotions:z.boolean(),preferredLocale:z.string().max(20).nullable().optional()}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.json({data:await updatePreferences(req.tenant!.tenantId,req.auth!.userId,p.data)});}catch(e){return next(e);}});
customerRouter.get("/commerce/customer/consents",async(req,res,next)=>{try{return res.json({data:await listConsents(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}});
customerRouter.post("/commerce/customer/consents",async(req,res,next)=>{try{const p=z.object({consentType:z.enum(["terms","privacy","marketing_email","marketing_sms"]),policyVersion:z.string().min(1).max(40),granted:z.boolean(),source:z.enum(["mobile","web","pos"]).default("mobile")}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.status(201).json({data:await recordConsent(req.tenant!.tenantId,req.auth!.userId,p.data)});}catch(e){return next(e);}});
customerRouter.get("/commerce/customer/privacy/requests",async(req,res,next)=>{try{return res.json({data:await listCustomerPrivacyRequests(req.tenant!.tenantId,req.auth!.userId)});}catch(e){return next(e);}});\ncustomerRouter.post("/commerce/customer/privacy/export",async(req,res,next)=>{try{const record=await requestPrivacyAction(req.tenant!.tenantId,req.auth!.userId,"export");const data=await exportCustomerData(req.tenant!.tenantId,req.auth!.userId);const completed=await completePrivacyExportRequest(req.tenant!.tenantId,req.auth!.userId,record.id,data);return res.status(200).json({data:{request:completed,export:data}});}catch(e){return next(e);}});
customerRouter.post("/commerce/customer/privacy/deletion",async(req,res,next)=>{try{const p=z.object({reason:z.string().max(500).nullable().optional()}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});return res.status(202).json({data:await requestPrivacyAction(req.tenant!.tenantId,req.auth!.userId,"deletion",p.data.reason)});}catch(e){return next(e);}});

// Customer-safe notification lifecycle. No destination, payload, provider IDs or internal error details are returned.
customerRouter.get("/commerce/customer/notification-activity",async(req,res,next)=>{
 try{
  const result=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query<any>(`SELECT o.id,o.template_code,o.channel,o.status,o.provider_delivery_status,o.provider_outcome_unknown_at,
    o.created_at,o.sent_at,o.provider_delivery_status_at,o.fallback_outbox_id,o.idempotency_key,
    a.event_type,a.occurred_at
   FROM identity.notification_outbox o
   LEFT JOIN identity.notification_delivery_attempts a ON a.outbox_id=o.id AND a.tenant_id=o.tenant_id
   WHERE o.tenant_id=:tenantId AND o.user_id=:userId
   ORDER BY COALESCE(a.occurred_at,o.created_at) DESC LIMIT 150`,
   {replacements:{tenantId:req.tenant!.tenantId,userId:req.auth!.userId},type:QueryTypes.SELECT,transaction:tx}));
  const {customerSafeNotificationStatus,notificationLifecycleRoot}=await import("../notifications/notification-lifecycle-contract.js");
  const byRoot=new Map<string,any>();
  for(const row of result){const root=notificationLifecycleRoot({id:row.id,idempotency_key:row.idempotency_key});const item=byRoot.get(root)??{id:root,items:[]};
   const status=customerSafeNotificationStatus({providerStatus:row.provider_delivery_status,outboxStatus:row.status,providerOutcomeUnknownAt:row.provider_outcome_unknown_at});
   item.items.push({role:String(row.idempotency_key??'').startsWith('notification-fallback:')?'fallback':'primary',channel:row.channel,status,createdAt:row.created_at,updatedAt:row.occurred_at??row.provider_delivery_status_at??row.sent_at??row.created_at,event:row.event_type??'queued'});byRoot.set(root,item);
  }
  return res.json({data:[...byRoot.values()].map(x=>({...x,items:x.items.sort((a:any,b:any)=>new Date(a.updatedAt).getTime()-new Date(b.updatedAt).getTime())}))});
 }catch(e){return next(e);}
});

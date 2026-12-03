import {Router} from "express";
import {z} from "zod";
import {requireAuth} from "../auth/middleware.js";
import {resolveTenantContext} from "../tenancy/context.js";
import {requireTenantPermission} from "../tenancy/authorization.js";
import {
 createCustomerPrivacyHold,decideCustomerPrivacyRequest,getCustomerRetentionPolicy,getPrivacyRequest,
 listPrivacyRequests,releaseCustomerPrivacyHold,updateCustomerRetentionPolicy
} from "./customer-privacy-admin-service.js";

export const customerPrivacyAdminRouter=Router();
customerPrivacyAdminRouter.use("/commerce/privacy",requireAuth,resolveTenantContext,requireTenantPermission("commerce.customer.privacy.manage"));

customerPrivacyAdminRouter.get("/commerce/privacy/requests",async(req,res,next)=>{
 try{
  const p=z.object({status:z.enum(["requested","processing","completed","rejected"]).optional(),limit:z.coerce.number().int().min(1).max(200).default(50)}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await listPrivacyRequests(req.tenant!.tenantId,p.data.status,p.data.limit)});
 }catch(e){return next(e);}
});
customerPrivacyAdminRouter.get("/commerce/privacy/requests/:requestId",async(req,res,next)=>{
 try{const id=z.string().uuid().safeParse(req.params.requestId);if(!id.success)return res.status(400).json({error:"INVALID_REQUEST_ID"});
  return res.json({data:await getPrivacyRequest(req.tenant!.tenantId,id.data)});
 }catch(e){return next(e);}
});
customerPrivacyAdminRouter.post("/commerce/privacy/requests/:requestId/decision",async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.requestId);
  const p=z.object({decision:z.enum(["approve","reject"]),note:z.string().trim().min(5).max(1000)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await decideCustomerPrivacyRequest(req.tenant!.tenantId,req.auth!.userId,id.data,p.data)});
 }catch(e){return next(e);}
});
customerPrivacyAdminRouter.get("/commerce/privacy/holds",async(req,res,next)=>{
 try{
  const p=z.object({customerId:z.string().uuid().optional(),active:z.enum(["true","false"]).optional()}).safeParse(req.query);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  const {withTenantTransaction}=await import("../tenancy/context.js");
  const {sequelize}=await import("../db/index.js");
  const {QueryTypes}=await import("sequelize");
  const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query<any>(`SELECT id,customer_id AS "customerId",hold_type AS "holdType",reason,source_reference AS "sourceReference",active,created_at AS "createdAt",released_at AS "releasedAt"
   FROM commerce.customer_privacy_holds WHERE tenant_id=:tenantId AND (:customerId IS NULL OR customer_id=:customerId)
    AND (:active IS NULL OR active=:active) ORDER BY active DESC,created_at DESC LIMIT 200`,
   {replacements:{tenantId:req.tenant!.tenantId,customerId:p.data.customerId??null,active:p.data.active===undefined?null:p.data.active==="true"},type:QueryTypes.SELECT,transaction:tx}));
  return res.json({data:rows});
 }catch(e){return next(e);}
});
customerPrivacyAdminRouter.post("/commerce/privacy/holds",async(req,res,next)=>{
 try{
  const p=z.object({customerId:z.string().uuid(),holdType:z.enum(["legal","financial","dispute","operational"]),
   reason:z.string().trim().min(10).max(1000),sourceReference:z.string().trim().max(160).nullable().optional()}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.status(201).json({data:await createCustomerPrivacyHold(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});
customerPrivacyAdminRouter.delete("/commerce/privacy/holds/:holdId",async(req,res,next)=>{
 try{
  const id=z.string().uuid().safeParse(req.params.holdId),p=z.object({note:z.string().trim().min(5).max(1000)}).strict().safeParse(req.body);
  if(!id.success||!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.success?undefined:p.error.flatten()});
  return res.json({data:await releaseCustomerPrivacyHold(req.tenant!.tenantId,req.auth!.userId,id.data,p.data.note)});
 }catch(e){return next(e);}
});
customerPrivacyAdminRouter.get("/commerce/privacy/retention-policy",async(req,res,next)=>{
 try{return res.json({data:await getCustomerRetentionPolicy(req.tenant!.tenantId)});}catch(e){return next(e);}
});
customerPrivacyAdminRouter.put("/commerce/privacy/retention-policy",async(req,res,next)=>{
 try{
  const p=z.object({notificationPayloadRetentionDays:z.number().int().min(30).max(3650),
   notificationDestinationRetentionDays:z.number().int().min(90).max(3650),
   privacyAuditRetentionYears:z.number().int().min(7).max(20)}).strict().safeParse(req.body);
  if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
  return res.json({data:await updateCustomerRetentionPolicy(req.tenant!.tenantId,req.auth!.userId,p.data)});
 }catch(e){return next(e);}
});

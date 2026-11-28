import { Router } from "express";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { withTenantTransaction } from "../tenancy/context.js";
import { requireRecentMfa } from "../auth/middleware.js";
import { writeAuditEvent } from "../platform/audit.js";
import { z } from "zod";
import { resolveTenantContext } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { requireAuth } from "../auth/middleware.js";
import { assignStoreMember, createStore, listStores, updateStoreStatus } from "./service.js";
import { resolveStoreContext } from "./middleware.js";
import { requireStorePermission } from "./authorization.js";

export const storesRouter = Router();
storesRouter.use(requireAuth, resolveTenantContext);

const createSchema = z.object({
  organizationId: z.string().uuid(),
  code: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().trim().min(2).max(180),
  storeType: z.enum(["supermarket","convenience","dark_store","warehouse","distribution_center"]),
  timezone: z.string().trim().min(3).max(80).optional(),
  currencyCode: z.string().length(3).optional(),
  locale: z.string().max(12).optional(),
  gstin: z.string().length(15).nullable().optional(),
  email: z.string().email().nullable().optional(),
  phone: z.string().max(32).nullable().optional(),
  address: z.object({
    line1: z.string().min(2).max(180), line2: z.string().max(180).nullable().optional(),
    locality: z.string().max(120).nullable().optional(), city: z.string().min(2).max(100),
    district: z.string().max(100).nullable().optional(), stateCode: z.string().length(2),
    postalCode: z.string().min(4).max(12), countryCode: z.string().length(2).optional()
  })
});

storesRouter.get("/stores", requireTenantPermission("store.read"), async (req, res, next) => {
  try {
    const organizationId = typeof req.query.organizationId === "string" ? req.query.organizationId : undefined;
    return res.json({ data: await listStores(req.tenant!.tenantId, organizationId) });
  } catch (error) { return next(error); }
});

storesRouter.post("/stores", requireRecentMfa, requireTenantPermission("store.create"), async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "VALIDATION_ERROR", details: parsed.error.flatten() });
    const created = await createStore(req.tenant!.tenantId, parsed.data, req.auth!.userId);
    await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"store.created",entityType:"store",entityId:created.id,request:req});
    return res.status(201).json({ data: created });
  } catch (error) { return next(error); }
});

storesRouter.patch("/stores/:storeId/status", requireRecentMfa, requireTenantPermission("store.manage"), async (req, res, next) => {
  try {
    const parsed = z.object({ status: z.enum(["active","inactive","suspended","closed"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "VALIDATION_ERROR", details: parsed.error.flatten() });
    const data = await updateStoreStatus(req.tenant!.tenantId, req.params.storeId, parsed.data.status);
    await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"store.status.changed",entityType:"store",entityId:req.params.storeId,request:req,metadata:{status:parsed.data.status}});
    return res.json({ data });
  } catch (error) { return next(error); }
});

storesRouter.post("/stores/:storeId/members", requireRecentMfa, requireTenantPermission("identity.roles.manage"), async (req, res, next) => {
  try {
    const parsed = z.object({ userId: z.string().uuid() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "VALIDATION_ERROR", details: parsed.error.flatten() });
    return res.status(201).json({ data: await assignStoreMember(req.tenant!.tenantId, req.params.storeId, parsed.data.userId) });
  } catch (error) { return next(error); }
});


storesRouter.put("/stores/:storeId/members/:userId/roles", requireRecentMfa, requireTenantPermission("identity.roles.manage"), async (req,res,next)=>{
  const parsed=z.object({roleIds:z.array(z.string().uuid()).max(100)}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  try {
    const assigned=await withTenantTransaction(req.tenant!.tenantId,async transaction=>{
      const member=await sequelize.query<{user_id:string}>(`SELECT user_id FROM store.store_memberships WHERE tenant_id=:tenantId AND store_id=:storeId AND user_id=:userId AND status='active' FOR UPDATE`,{replacements:{tenantId:req.tenant!.tenantId,storeId:req.params.storeId,userId:req.params.userId},type:QueryTypes.SELECT,transaction});
      if(!member.length)throw new Error("STORE_MEMBER_NOT_FOUND");
      const roles=await sequelize.query<{id:string}>(`SELECT DISTINCT r.id FROM identity.roles r JOIN tenant.tenant_roles tr ON tr.role_id=r.id WHERE tr.tenant_id=:tenantId AND r.id IN (:roleIds)`,{replacements:{tenantId:req.tenant!.tenantId,roleIds:parsed.data.roleIds.length?parsed.data.roleIds:['00000000-0000-0000-0000-000000000000']},type:QueryTypes.SELECT,transaction});
      if(roles.length!==new Set(parsed.data.roleIds).size)throw new Error("ROLE_NOT_FOUND");
      await sequelize.query(`DELETE FROM store.store_roles WHERE tenant_id=:tenantId AND store_id=:storeId AND user_id=:userId`,{replacements:{tenantId:req.tenant!.tenantId,storeId:req.params.storeId,userId:req.params.userId},transaction});
      for(const role of roles)await sequelize.query(`INSERT INTO store.store_roles(tenant_id,store_id,user_id,role_id) VALUES(:tenantId,:storeId,:userId,:roleId)`,{replacements:{tenantId:req.tenant!.tenantId,storeId:req.params.storeId,userId:req.params.userId,roleId:role.id},transaction});
      return roles.length;
    });
    await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"store.member.roles.updated",entityType:"user",entityId:req.params.userId,request:req,metadata:{storeId:req.params.storeId,roleCount:assigned}});
    return res.json({data:{assignedRoles:assigned}});
  }catch(error){if(error instanceof Error&&["STORE_MEMBER_NOT_FOUND","ROLE_NOT_FOUND"].includes(error.message))return res.status(404).json({error:error.message});return next(error);}
});

const addressSchema = z.object({
  addressType:z.enum(["registered","billing","shipping"]),line1:z.string().trim().min(2).max(180),line2:z.string().max(180).nullable().optional(),
  locality:z.string().max(120).nullable().optional(),city:z.string().trim().min(2).max(100),district:z.string().max(100).nullable().optional(),
  stateCode:z.string().length(2),postalCode:z.string().min(4).max(12),countryCode:z.string().length(2).default("IN"),
  latitude:z.number().min(-90).max(90).nullable().optional(),longitude:z.number().min(-180).max(180).nullable().optional()
}).refine(v=>(v.latitude==null)===(v.longitude==null),{message:"Latitude and longitude must be supplied together"});

storesRouter.get("/stores/:storeId/addresses", resolveStoreContext, requireStorePermission("store.read"), async(req,res,next)=>{
  try {const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query(
    `SELECT id,address_type,line1,line2,locality,city,district,state_code,postal_code,country_code,latitude,longitude FROM store.store_addresses WHERE tenant_id=:tenantId AND store_id=:storeId ORDER BY address_type`,
    {replacements:{tenantId:req.tenant!.tenantId,storeId:req.store!.id},type:QueryTypes.SELECT,transaction:tx}));return res.json({data:rows});}catch(e){return next(e);}
});
storesRouter.put("/stores/:storeId/addresses", resolveStoreContext, requireStorePermission("store.update"), async(req,res,next)=>{
  const parsed=addressSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  try {const a=parsed.data;const rows=await withTenantTransaction(req.tenant!.tenantId,async tx=>{
    const replacements={tenantId:req.tenant!.tenantId,storeId:req.store!.id,...a,line2:a.line2??null,locality:a.locality??null,district:a.district??null,latitude:a.latitude??null,longitude:a.longitude??null};
    await sequelize.query(`SELECT id FROM store.stores WHERE id=:storeId AND tenant_id=:tenantId FOR UPDATE`,{replacements,type:QueryTypes.SELECT,transaction:tx});
    const updated=await sequelize.query(`UPDATE store.store_addresses SET line1=:line1,line2=:line2,locality=:locality,city=:city,district=:district,state_code=:stateCode,postal_code=:postalCode,country_code=:countryCode,latitude=:latitude,longitude=:longitude,updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND address_type=:addressType RETURNING id,address_type,line1,line2,locality,city,district,state_code,postal_code,country_code,latitude,longitude`,{replacements,type:QueryTypes.SELECT,transaction:tx});
    if(updated.length)return updated;
    return sequelize.query(`INSERT INTO store.store_addresses(tenant_id,store_id,address_type,line1,line2,locality,city,district,state_code,postal_code,country_code,latitude,longitude) VALUES(:tenantId,:storeId,:addressType,:line1,:line2,:locality,:city,:district,:stateCode,:postalCode,:countryCode,:latitude,:longitude) RETURNING id,address_type,line1,line2,locality,city,district,state_code,postal_code,country_code,latitude,longitude`,{replacements,type:QueryTypes.SELECT,transaction:tx});
  });
    await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"store.address.upserted",entityType:"store",entityId:req.store!.id,request:req,metadata:{addressType:a.addressType}});return res.json({data:rows[0]});
  }catch(e){return next(e);}
});
const hoursSchema=z.object({hours:z.array(z.object({weekday:z.number().int().min(0).max(6),isClosed:z.boolean(),opensAt:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(),closesAt:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable()}).refine(h=>h.isClosed?(h.opensAt===null&&h.closesAt===null):(!!h.opensAt&&!!h.closesAt&&h.opensAt!==h.closesAt),{message:"Closed days require null times; open days require distinct opening and closing times"})).length(7)}).refine(v=>new Set(v.hours.map(h=>h.weekday)).size===7,{message:"Exactly one entry for each weekday is required"});
storesRouter.get("/stores/:storeId/operating-hours",resolveStoreContext,requireStorePermission("store.read"),async(req,res,next)=>{
 try{const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query(`SELECT weekday,is_closed,opens_at,closes_at FROM store.store_operating_hours WHERE tenant_id=:tenantId AND store_id=:storeId ORDER BY weekday`,{replacements:{tenantId:req.tenant!.tenantId,storeId:req.store!.id},type:QueryTypes.SELECT,transaction:tx}));return res.json({data:rows});}catch(e){return next(e);}
});
storesRouter.put("/stores/:storeId/operating-hours",resolveStoreContext,requireStorePermission("store.update"),async(req,res,next)=>{
 const parsed=hoursSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
 try{const rows=await withTenantTransaction(req.tenant!.tenantId,async tx=>{await sequelize.query(`SELECT id FROM store.stores WHERE id=:storeId AND tenant_id=:tenantId FOR UPDATE`,{replacements:{tenantId:req.tenant!.tenantId,storeId:req.store!.id},type:QueryTypes.SELECT,transaction:tx});await sequelize.query(`DELETE FROM store.store_operating_hours WHERE tenant_id=:tenantId AND store_id=:storeId`,{replacements:{tenantId:req.tenant!.tenantId,storeId:req.store!.id},transaction:tx});for(const h of parsed.data.hours){await sequelize.query(`INSERT INTO store.store_operating_hours(tenant_id,store_id,weekday,is_closed,opens_at,closes_at) VALUES(:tenantId,:storeId,:weekday,:isClosed,:opensAt,:closesAt)`,{replacements:{tenantId:req.tenant!.tenantId,storeId:req.store!.id,weekday:h.weekday,isClosed:h.isClosed,opensAt:h.opensAt,closesAt:h.closesAt},transaction:tx});}return sequelize.query(`SELECT weekday,is_closed,opens_at,closes_at FROM store.store_operating_hours WHERE tenant_id=:tenantId AND store_id=:storeId ORDER BY weekday`,{replacements:{tenantId:req.tenant!.tenantId,storeId:req.store!.id},type:QueryTypes.SELECT,transaction:tx});});
 await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"store.operating_hours.replaced",entityType:"store",entityId:req.store!.id,request:req,metadata:{days:7}});return res.json({data:rows});}catch(e){return next(e);}
});

storesRouter.patch("/stores/:storeId",resolveStoreContext,requireStorePermission("store.update"),async(req,res,next)=>{
 const parsed=z.object({name:z.string().trim().min(2).max(180).optional(),timezone:z.string().trim().min(3).max(80).optional(),currencyCode:z.string().length(3).optional(),locale:z.string().max(12).optional(),gstin:z.string().length(15).nullable().optional(),email:z.string().email().nullable().optional(),phone:z.string().max(32).nullable().optional()}).refine(v=>Object.keys(v).length>0).safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
 try{const p=parsed.data;const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query(`UPDATE store.stores SET name=COALESCE(:name,name),timezone=COALESCE(:timezone,timezone),currency_code=COALESCE(:currencyCode,currency_code),locale=COALESCE(:locale,locale),gstin=CASE WHEN :hasGstin THEN :gstin ELSE gstin END,email=CASE WHEN :hasEmail THEN :email ELSE email END,phone=CASE WHEN :hasPhone THEN :phone ELSE phone END,updated_at=now() WHERE id=:storeId AND tenant_id=:tenantId RETURNING id,code,name,status,timezone,currency_code,locale,gstin,email,phone`,{replacements:{storeId:req.store!.id,tenantId:req.tenant!.tenantId,name:p.name??null,timezone:p.timezone??null,currencyCode:p.currencyCode??null,locale:p.locale??null,hasGstin:Object.hasOwn(p,"gstin"),gstin:p.gstin??null,hasEmail:Object.hasOwn(p,"email"),email:p.email??null,hasPhone:Object.hasOwn(p,"phone"),phone:p.phone??null},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)return res.status(404).json({error:"STORE_NOT_FOUND"});await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"store.profile.updated",entityType:"store",entityId:req.store!.id,request:req});return res.json({data:rows[0]});}catch(e){return next(e);}
});
storesRouter.delete("/stores/:storeId/members/:userId",requireRecentMfa,requireTenantPermission("identity.roles.manage"),async(req,res,next)=>{
 try{const rows=await withTenantTransaction(req.tenant!.tenantId,async tx=>{await sequelize.query(`DELETE FROM store.store_roles WHERE tenant_id=:tenantId AND store_id=:storeId AND user_id=:userId`,{replacements:{tenantId:req.tenant!.tenantId,storeId:req.params.storeId,userId:req.params.userId},transaction:tx});return sequelize.query(`UPDATE store.store_memberships SET status='suspended',updated_at=now() WHERE tenant_id=:tenantId AND store_id=:storeId AND user_id=:userId AND status='active' RETURNING id,user_id,status`,{replacements:{tenantId:req.tenant!.tenantId,storeId:req.params.storeId,userId:req.params.userId},type:QueryTypes.SELECT,transaction:tx});});if(!rows.length)return res.status(404).json({error:"STORE_MEMBER_NOT_FOUND"});await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"store.member.suspended",entityType:"store_membership",entityId:(rows[0] as {id:string}).id,request:req});return res.json({data:rows[0]});}catch(e){return next(e);}
});

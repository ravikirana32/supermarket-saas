import { Router } from "express";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { requireAuth, requireRecentMfa } from "../auth/middleware.js";
import { resolveTenantContext, withTenantTransaction } from "../tenancy/context.js";
import { requireTenantPermission } from "../tenancy/authorization.js";
import { writeAuditEvent } from "../platform/audit.js";
import { rateLimit } from "../security/rate-limit.js";

export const organizationRouter = Router();
organizationRouter.use(requireAuth, resolveTenantContext);
const organizationSchema = z.object({ name:z.string().trim().min(2).max(180), legalName:z.string().trim().max(220).nullable().optional() });

organizationRouter.get("/organizations", requireTenantPermission("organization.manage"), async (req,res,next)=>{
  try { const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query(
    `SELECT o.id,o.name,o.legal_name,o.status,o.created_at,o.updated_at,
      (SELECT count(*)::int FROM store.stores s WHERE s.tenant_id=o.tenant_id AND s.organization_id=o.id AND s.status='active') AS active_store_count
     FROM organization.organizations o WHERE o.tenant_id=:tenantId ORDER BY o.name`,
    {replacements:{tenantId:req.tenant!.tenantId},type:QueryTypes.SELECT,transaction:tx})); return res.json({data:rows}); }
  catch(e){return next(e);}
});
organizationRouter.post("/organizations", requireRecentMfa, requireTenantPermission("organization.manage"), async(req,res,next)=>{
  const parsed=organizationSchema.safeParse(req.body); if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  try { const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query(
    `INSERT INTO organization.organizations(tenant_id,name,legal_name) VALUES(:tenantId,:name,:legalName) RETURNING id,name,legal_name,status`,
    {replacements:{tenantId:req.tenant!.tenantId,...parsed.data,legalName:parsed.data.legalName??null},type:QueryTypes.SELECT,transaction:tx}));
    await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"organization.created",entityType:"organization",entityId:(rows[0] as {id:string}).id,request:req});
    return res.status(201).json({data:rows[0]}); } catch(e){return next(e);}
});
organizationRouter.patch("/organizations/:organizationId", requireRecentMfa, requireTenantPermission("organization.manage"), async(req,res,next)=>{
  const parsed=organizationSchema.partial().refine(v=>Object.keys(v).length>0).safeParse(req.body); if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR",details:parsed.error.flatten()});
  try { const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query(
    `UPDATE organization.organizations SET name=COALESCE(:name,name),legal_name=CASE WHEN :hasLegal THEN :legalName ELSE legal_name END,updated_at=now()
      WHERE id=:id AND tenant_id=:tenantId AND status<>'archived' RETURNING id,name,legal_name,status`,
    {replacements:{id:req.params.organizationId,tenantId:req.tenant!.tenantId,name:parsed.data.name??null,hasLegal:Object.hasOwn(parsed.data,"legalName"),legalName:parsed.data.legalName??null},type:QueryTypes.SELECT,transaction:tx}));
    if(!rows.length)return res.status(404).json({error:"ORGANIZATION_NOT_FOUND_OR_ARCHIVED"});
    await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"organization.updated",entityType:"organization",entityId:req.params.organizationId,request:req}); return res.json({data:rows[0]});
  }catch(e){return next(e);}
});
organizationRouter.post("/organizations/:organizationId/archive", requireRecentMfa, requireTenantPermission("organization.manage"), async(req,res,next)=>{
  try { const rows=await withTenantTransaction(req.tenant!.tenantId,async tx=>{
    const active=await sequelize.query<{count:number}>(`SELECT count(*)::int AS count FROM store.stores WHERE tenant_id=:tenantId AND organization_id=:id AND status IN ('active','suspended')`,{replacements:{tenantId:req.tenant!.tenantId,id:req.params.organizationId},type:QueryTypes.SELECT,transaction:tx});
    if(active[0]?.count)throw Object.assign(new Error("ORGANIZATION_HAS_ACTIVE_STORES"),{statusCode:409});
    return sequelize.query(`UPDATE organization.organizations SET status='archived',archived_at=now(),updated_at=now() WHERE id=:id AND tenant_id=:tenantId AND status<>'archived' RETURNING id,status,archived_at`,{replacements:{tenantId:req.tenant!.tenantId,id:req.params.organizationId},type:QueryTypes.SELECT,transaction:tx});
  }); if(!rows.length)return res.status(404).json({error:"ORGANIZATION_NOT_FOUND"});
    await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"organization.archived",entityType:"organization",entityId:req.params.organizationId,request:req});return res.json({data:rows[0]});
  }catch(e){return next(e);}
});
organizationRouter.get("/organizations/:organizationId/members", requireTenantPermission("organization.manage"), async(req,res,next)=>{
  try { const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query(
    `SELECT om.id,om.user_id,om.status,om.created_at FROM organization.organization_members om JOIN organization.organizations o ON o.id=om.organization_id AND o.tenant_id=om.tenant_id WHERE om.tenant_id=:tenantId AND om.organization_id=:id ORDER BY om.created_at`,
    {replacements:{tenantId:req.tenant!.tenantId,id:req.params.organizationId},type:QueryTypes.SELECT,transaction:tx}));return res.json({data:rows});}catch(e){return next(e);}
});
organizationRouter.put("/organizations/:organizationId/members/:userId", requireRecentMfa, requireTenantPermission("organization.manage"), async(req,res,next)=>{
  const parsed=z.object({status:z.enum(["invited","active","suspended"]).default("active")}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:"VALIDATION_ERROR"});
  try { const rows=await withTenantTransaction(req.tenant!.tenantId,async tx=>{
    const org=await sequelize.query<{id:string;invitation_approval_required:boolean}>(`SELECT id,invitation_approval_required FROM organization.organizations WHERE id=:id AND tenant_id=:tenantId AND status='active'`,{replacements:{id:req.params.organizationId,tenantId:req.tenant!.tenantId},type:QueryTypes.SELECT,transaction:tx});
    if(!org.length)throw Object.assign(new Error("ORGANIZATION_NOT_FOUND"),{statusCode:404});
    const member=await sequelize.query<{user_id:string}>(`SELECT user_id FROM tenant.tenant_memberships WHERE tenant_id=:tenantId AND user_id=:userId AND status='active'`,{replacements:{tenantId:req.tenant!.tenantId,userId:req.params.userId},type:QueryTypes.SELECT,transaction:tx});
    if(!member.length)throw Object.assign(new Error("ACTIVE_TENANT_MEMBER_REQUIRED"),{statusCode:409});
    return sequelize.query(`INSERT INTO organization.organization_members(tenant_id,organization_id,user_id,status) VALUES(:tenantId,:organizationId,:userId,:status) ON CONFLICT(organization_id,user_id) DO UPDATE SET status=EXCLUDED.status,updated_at=now() RETURNING id,user_id,status`,{replacements:{tenantId:req.tenant!.tenantId,organizationId:req.params.organizationId,userId:req.params.userId,status:parsed.data.status},type:QueryTypes.SELECT,transaction:tx});
  }); await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"organization.member.upserted",entityType:"organization_member",entityId:(rows[0] as {id:string}).id,request:req,metadata:{organizationId:req.params.organizationId,userId:req.params.userId,status:parsed.data.status}});return res.json({data:rows[0]});
  }catch(e){return next(e);}
});
organizationRouter.delete("/organizations/:organizationId/members/:userId", requireRecentMfa, requireTenantPermission("organization.manage"), async(req,res,next)=>{
  try { const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query(`DELETE FROM organization.organization_members WHERE tenant_id=:tenantId AND organization_id=:organizationId AND user_id=:userId RETURNING id`,{replacements:{tenantId:req.tenant!.tenantId,organizationId:req.params.organizationId,userId:req.params.userId},type:QueryTypes.SELECT,transaction:tx}));
    if(!rows.length)return res.status(404).json({error:"ORGANIZATION_MEMBER_NOT_FOUND"});await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"organization.member.removed",entityType:"organization_member",entityId:(rows[0] as {id:string}).id,request:req,metadata:{organizationId:req.params.organizationId,userId:req.params.userId}});return res.status(204).send();
  }catch(e){return next(e);}
});


const invitationSchema=z.object({email:z.string().trim().email().max(320).transform(v=>v.toLowerCase()),expiresInDays:z.number().int().min(1).max(30).default(7)});
organizationRouter.post("/organizations/:organizationId/invitations",requireRecentMfa,requireTenantPermission("organization.invite.manage"),async(req,res,next)=>{
 const p=invitationSchema.safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR",details:p.error.flatten()});
 try{const rawToken=randomBytes(32).toString("base64url"),tokenHash=createHash("sha256").update(rawToken).digest("hex");
 const rows=await withTenantTransaction(req.tenant!.tenantId,async tx=>{
  const org=await sequelize.query<{id:string}>(`SELECT id,invitation_approval_required FROM organization.organizations WHERE id=:id AND tenant_id=:tenantId AND status='active'`,{replacements:{id:req.params.organizationId,tenantId:req.tenant!.tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!org.length)throw Object.assign(new Error("ORGANIZATION_NOT_FOUND"),{statusCode:404});
  const user=await sequelize.query<{id:string}>(`SELECT id FROM identity.users WHERE lower(email)=:email AND status='active'`,{replacements:{email:p.data.email},type:QueryTypes.SELECT,transaction:tx});
  if(user.length){const member=await sequelize.query<{id:string}>(`SELECT id FROM organization.organization_members WHERE tenant_id=:tenantId AND organization_id=:orgId AND user_id=:userId AND status='active'`,{replacements:{tenantId:req.tenant!.tenantId,orgId:req.params.organizationId,userId:user[0].id},type:QueryTypes.SELECT,transaction:tx});if(member.length)throw Object.assign(new Error("USER_ALREADY_ACTIVE_IN_ORGANIZATION"),{statusCode:409});}
  const invitation=await sequelize.query<{id:string;email:string;status:string;expires_at:Date}>(`INSERT INTO organization.organization_invitations(tenant_id,organization_id,email,token_hash,invited_by,expires_at,approval_required,approval_status) VALUES(:tenantId,:orgId,:email,:tokenHash,:actor,now()+(:days * interval '1 day'),:approvalRequired,:approvalStatus) RETURNING id,email,status,expires_at,approval_required,approval_status`,{replacements:{tenantId:req.tenant!.tenantId,orgId:req.params.organizationId,email:p.data.email,tokenHash,actor:req.auth!.userId,days:p.data.expiresInDays,approvalRequired:org[0].invitation_approval_required===true,approvalStatus:org[0].invitation_approval_required===true?"pending":"not_required"},type:QueryTypes.SELECT,transaction:tx});
  if(org[0].invitation_approval_required===true)return [{...invitation[0],outboxId:null}];
  const publicBase=(process.env.CUSTOMER_APP_URL??process.env.PUBLIC_APP_URL??"").replace(/\/$/,"");
  const invitationUrl=publicBase?`${publicBase}/accept-invitation?token=${encodeURIComponent(rawToken)}`:null;
  const outbox=await sequelize.query<{id:string}>(`INSERT INTO identity.notification_outbox(tenant_id,user_id,channel,template_code,destination,payload,idempotency_key) VALUES(:tenantId,:userId,'email','organization.invitation',:email,CAST(:payload AS jsonb),:idempotencyKey) RETURNING id`,{replacements:{tenantId:req.tenant!.tenantId,userId:req.auth!.userId,email:p.data.email,idempotencyKey:`organization-invitation:${invitation[0].id}`,payload:JSON.stringify({invitationId:invitation[0].id,organizationId:req.params.organizationId,invitationToken:rawToken,invitationUrl,expiresAt:invitation[0].expires_at})},type:QueryTypes.SELECT,transaction:tx});
  return [{...invitation[0],outboxId:outbox[0].id}];
 });
 await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"organization.invitation.created",entityType:"organization_invitation",entityId:(rows[0] as {id:string}).id,request:req,metadata:{organizationId:req.params.organizationId,email:p.data.email}});
 return res.status(202).json({data:rows[0],deliveryStatus:rows[0].approval_status==="pending"?"awaiting_approval":"queued",message:rows[0].approval_status==="pending"?"Invitation awaits an authorized approver.":"Invitation email queued for the configured notification worker."});
 }catch(e){return next(e);}
});

organizationRouter.patch("/organizations/:organizationId/invitation-policy",requireRecentMfa,requireTenantPermission("organization.manage"),async(req,res,next)=>{
 const p=z.object({approvalRequired:z.boolean()}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 try{const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query(`UPDATE organization.organizations SET invitation_approval_required=:required,updated_at=now() WHERE id=:id AND tenant_id=:tenantId AND status='active' RETURNING id,invitation_approval_required`,{replacements:{required:p.data.approvalRequired,id:req.params.organizationId,tenantId:req.tenant!.tenantId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)return res.status(404).json({error:"ORGANIZATION_NOT_FOUND"});await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"organization.invitation_policy.updated",entityType:"organization",entityId:req.params.organizationId,request:req});return res.json({data:rows[0]});
 }catch(e){return next(e);}
});
organizationRouter.post("/organizations/:organizationId/invitations/:invitationId/approve",requireRecentMfa,requireTenantPermission("organization.invite.approve"),async(req,res,next)=>{
 try{const rawToken=randomBytes(32).toString("base64url"),tokenHash=createHash("sha256").update(rawToken).digest("hex");
 const result=await withTenantTransaction(req.tenant!.tenantId,async tx=>{
  const rows=await sequelize.query<any>(`SELECT id,email,invited_by,expires_at FROM organization.organization_invitations WHERE id=:id AND organization_id=:orgId AND tenant_id=:tenantId AND status='pending' AND approval_status='pending' AND expires_at>now() FOR UPDATE`,{replacements:{id:req.params.invitationId,orgId:req.params.organizationId,tenantId:req.tenant!.tenantId},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw Object.assign(new Error("PENDING_INVITATION_APPROVAL_NOT_FOUND"),{statusCode:404});
  if(rows[0].invited_by===req.auth!.userId)throw Object.assign(new Error("INVITATION_SELF_APPROVAL_NOT_ALLOWED"),{statusCode:403});
  const approved=await sequelize.query<any>(`UPDATE organization.organization_invitations SET approval_status='approved',approved_by=:actor,approved_at=now(),token_hash=:tokenHash,updated_at=now() WHERE id=:id RETURNING id,email,status,approval_status,approved_at,expires_at`,{replacements:{actor:req.auth!.userId,tokenHash,id:rows[0].id},type:QueryTypes.SELECT,transaction:tx});
  const publicBase=(process.env.CUSTOMER_APP_URL??process.env.PUBLIC_APP_URL??"").replace(/\/$/,"");
  const invitationUrl=publicBase?`${publicBase}/accept-invitation?token=${encodeURIComponent(rawToken)}`:null;
  const outbox=await sequelize.query<any>(`INSERT INTO identity.notification_outbox(tenant_id,user_id,channel,template_code,destination,payload,idempotency_key) VALUES(:tenantId,:userId,'email','organization.invitation',:email,CAST(:payload AS jsonb),:key) RETURNING id`,{replacements:{tenantId:req.tenant!.tenantId,userId:req.auth!.userId,email:rows[0].email,key:`organization-invitation:${rows[0].id}`,payload:JSON.stringify({invitationId:rows[0].id,organizationId:req.params.organizationId,invitationToken:rawToken,invitationUrl,expiresAt:rows[0].expires_at})},type:QueryTypes.SELECT,transaction:tx});
  return {...approved[0],outboxId:outbox[0].id};
 });
 await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"organization.invitation.approved",entityType:"organization_invitation",entityId:req.params.invitationId,request:req});return res.status(202).json({data:result,deliveryStatus:"queued"});
 }catch(e){return next(e);}
});
organizationRouter.post("/organizations/:organizationId/invitations/:invitationId/reject",requireRecentMfa,requireTenantPermission("organization.invite.approve"),async(req,res,next)=>{
 const p=z.object({reason:z.string().trim().min(5).max(500)}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 try{const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query<any>(`UPDATE organization.organization_invitations SET status='revoked',approval_status='rejected',revoked_at=now(),updated_at=now() WHERE id=:id AND organization_id=:orgId AND tenant_id=:tenantId AND status='pending' AND approval_status='pending' RETURNING id,email,status,approval_status`,{replacements:{id:req.params.invitationId,orgId:req.params.organizationId,tenantId:req.tenant!.tenantId},type:QueryTypes.SELECT,transaction:tx}));
 if(!rows.length)return res.status(404).json({error:"PENDING_INVITATION_APPROVAL_NOT_FOUND"});await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"organization.invitation.rejected",entityType:"organization_invitation",entityId:req.params.invitationId,request:req,metadata:{reason:p.data.reason}});return res.json({data:rows[0]});
 }catch(e){return next(e);}
});

organizationRouter.get("/organizations/:organizationId/invitations",requireTenantPermission("organization.invite.manage"),async(req,res,next)=>{try{const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query(`SELECT id,email,status,approval_required,approval_status,approved_by,approved_at,expires_at,accepted_at,created_at FROM organization.organization_invitations WHERE tenant_id=:tenantId AND organization_id=:orgId ORDER BY created_at DESC`,{replacements:{tenantId:req.tenant!.tenantId,orgId:req.params.organizationId},type:QueryTypes.SELECT,transaction:tx}));return res.json({data:rows});}catch(e){return next(e);}});
export const organizationInvitationAcceptanceRouter = Router();
organizationInvitationAcceptanceRouter.use(requireAuth,rateLimit({windowMs:60_000,max:10,key:req=>`${req.ip??"unknown"}:org-invitation-accept`}));
organizationInvitationAcceptanceRouter.post("/organizations/invitations/accept",async(req,res,next)=>{
 const p=z.object({token:z.string().min(32).max(128)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:"VALIDATION_ERROR"});
 try{const hash=createHash("sha256").update(p.data.token).digest("hex");const result=await sequelize.transaction(async tx=>{
  await sequelize.query("SELECT set_config('app.invitation_token_hash',:hash,true)",{replacements:{hash},transaction:tx});
  const rows=await sequelize.query<{id:string;tenant_id:string;organization_id:string;email:string}>(`SELECT id,tenant_id,organization_id,email FROM organization.organization_invitations WHERE token_hash=:hash AND status='pending' AND approval_status IN ('not_required','approved') AND expires_at>now() FOR UPDATE`,{replacements:{hash},type:QueryTypes.SELECT,transaction:tx});
  if(!rows.length)throw Object.assign(new Error("INVITATION_INVALID_OR_EXPIRED"),{statusCode:410});const inv=rows[0];
  await sequelize.query("SELECT set_config('app.tenant_id',:tenantId,true)",{replacements:{tenantId:inv.tenant_id},transaction:tx});
  const user=await sequelize.query<{id:string;email:string}>(`SELECT id,email FROM identity.users WHERE id=:userId AND status='active'`,{replacements:{userId:req.auth!.userId},type:QueryTypes.SELECT,transaction:tx});
  if(!user.length||user[0].email?.toLowerCase()!==inv.email.toLowerCase())throw Object.assign(new Error("INVITATION_EMAIL_MISMATCH"),{statusCode:403});
  await sequelize.query(`INSERT INTO tenant.tenant_memberships(tenant_id,user_id,status) VALUES(:tenantId,:userId,'active') ON CONFLICT(tenant_id,user_id) DO UPDATE SET status='active',updated_at=now()`,{replacements:{tenantId:inv.tenant_id,userId:req.auth!.userId},transaction:tx});
  await sequelize.query(`INSERT INTO organization.organization_members(tenant_id,organization_id,user_id,status) VALUES(:tenantId,:orgId,:userId,'active') ON CONFLICT(organization_id,user_id) DO UPDATE SET status='active',updated_at=now()`,{replacements:{tenantId:inv.tenant_id,orgId:inv.organization_id,userId:req.auth!.userId},transaction:tx});
  await sequelize.query(`UPDATE organization.organization_invitations SET status='accepted',accepted_by=:userId,accepted_at=now(),updated_at=now() WHERE id=:id`,{replacements:{userId:req.auth!.userId,id:inv.id},transaction:tx});return inv;
 });await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:result.tenant_id,eventType:"organization.invitation.accepted",entityType:"organization_invitation",entityId:result.id,request:req,metadata:{organizationId:result.organization_id}});return res.json({data:{organizationId:result.organization_id,tenantId:result.tenant_id,status:"accepted"}});
 }catch(e){return next(e);}
});
organizationRouter.post("/organizations/:organizationId/invitations/:invitationId/revoke",requireRecentMfa,requireTenantPermission("organization.invite.manage"),async(req,res,next)=>{try{const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query(`UPDATE organization.organization_invitations SET status='revoked',revoked_at=now(),updated_at=now() WHERE id=:id AND organization_id=:orgId AND tenant_id=:tenantId AND status='pending' RETURNING id,status`,{replacements:{id:req.params.invitationId,orgId:req.params.organizationId,tenantId:req.tenant!.tenantId},type:QueryTypes.SELECT,transaction:tx}));if(!rows.length)return res.status(404).json({error:"PENDING_INVITATION_NOT_FOUND"});await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:"organization.invitation.revoked",entityType:"organization_invitation",entityId:req.params.invitationId,request:req});return res.json({data:rows[0]});}catch(e){return next(e);}});

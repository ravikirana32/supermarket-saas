
import { Router } from "express";
import { z } from "zod";
import { QueryTypes } from "sequelize";
import { sequelize } from "../db/index.js";
import { resolveTenantContext } from "./context.js";
import { requireAuth, requireRecentMfa } from "../auth/middleware.js";
import { requirePlatformPermission } from "../platform/authorization.js";
import { writeAuditEvent } from "../platform/audit.js";
import { requireTenantPermission } from "./authorization.js";
import { withTenantTransaction } from "./context.js";

export const tenancyRouter = Router();
tenancyRouter.use(requireAuth);
const createTenantSchema = z.object({
  name: z.string().trim().min(2).max(180),
  slug: z.string().trim().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
});

/** Deprecated bootstrap provisioning now requires persisted platform authorization. */
tenancyRouter.post("/tenants", requirePlatformPermission("platform.tenants.create"), async (req, res, next) => {
  try {
    const parsed = createTenantSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "VALIDATION_ERROR", details: parsed.error.flatten() });
    const rows = await sequelize.query<{ id: string; slug: string; name: string }>(
      `INSERT INTO tenant.tenants (name, slug) VALUES (:name, :slug) RETURNING id, slug, name`,
      { replacements: parsed.data, type: QueryTypes.SELECT }
    );
    await sequelize.query(
      `INSERT INTO tenant.tenant_memberships (tenant_id, user_id, status) VALUES (:tenantId, :userId, 'active')`,
      { replacements: { tenantId: rows[0].id, userId: req.auth!.userId } }
    );
    await writeAuditEvent({ actorUserId: req.auth!.userId, tenantId: rows[0].id,
      eventType: "tenant.provisioned.legacy", entityType: "tenant", entityId: rows[0].id, request: req });
    return res.status(201).json({ data: rows[0] });
  } catch (error) { return next(error); }
});
tenancyRouter.get("/tenants/:tenantSlug/context", resolveTenantContext, (req, res) => {
  return res.json({ data: req.tenant });
});


// Tenant-scoped RBAC administration. Every mutation is membership- and permission-gated.
tenancyRouter.get('/tenant/:tenantSlug/security/permissions', resolveTenantContext, requireTenantPermission('identity.roles.manage'), async (_req,res,next) => {
  try { const rows=await sequelize.query('SELECT code,description FROM identity.permissions ORDER BY code',{type:QueryTypes.SELECT}); return res.json({data:rows}); } catch(e){return next(e);}
});
tenancyRouter.get('/tenant/:tenantSlug/security/roles', resolveTenantContext, requireTenantPermission('identity.roles.manage'), async (req,res,next) => {
  try { const rows=await withTenantTransaction(req.tenant!.tenantId,tx=>sequelize.query(
    `SELECT r.id,r.code,r.name,COALESCE(jsonb_agg(p.code) FILTER (WHERE p.code IS NOT NULL),'[]'::jsonb) AS permissions
       FROM identity.roles r LEFT JOIN identity.role_permissions rp ON rp.role_id=r.id LEFT JOIN identity.permissions p ON p.id=rp.permission_id
      WHERE EXISTS (SELECT 1 FROM tenant.tenant_roles tr WHERE tr.tenant_id=:tenantId AND tr.role_id=r.id)
      GROUP BY r.id ORDER BY r.code`,{replacements:{tenantId:req.tenant!.tenantId},type:QueryTypes.SELECT,transaction:tx})); return res.json({data:rows}); } catch(e){return next(e);}
});
tenancyRouter.post('/tenant/:tenantSlug/security/roles', resolveTenantContext, requireRecentMfa, requireTenantPermission('identity.roles.manage'), async (req,res,next) => {
  const parsed=z.object({code:z.string().trim().min(3).max(100).regex(/^[a-z][a-z0-9_.-]+$/),name:z.string().trim().min(2).max(150),permissionCodes:z.array(z.string().min(2).max(150)).max(200)}).safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR',details:parsed.error.flatten()});
  try { const result=await withTenantTransaction(req.tenant!.tenantId,async tx=>{
    const created=await sequelize.query<{id:string;code:string;name:string}>(`INSERT INTO identity.roles(code,name) VALUES(:code,:name) RETURNING id,code,name`,{replacements:{code:parsed.data.code,name:parsed.data.name},type:QueryTypes.SELECT,transaction:tx});
    const perms=await sequelize.query<{id:string;code:string}>(`SELECT id,code FROM identity.permissions WHERE code IN (:codes)`,{replacements:{codes:parsed.data.permissionCodes.length?parsed.data.permissionCodes:['__none__']},type:QueryTypes.SELECT,transaction:tx});
    if(perms.length!==new Set(parsed.data.permissionCodes).size)throw new Error('UNKNOWN_PERMISSION_CODE');
    for(const permission of perms)await sequelize.query(`INSERT INTO identity.role_permissions(role_id,permission_id) VALUES(:roleId,:permissionId) ON CONFLICT DO NOTHING`,{replacements:{roleId:created[0].id,permissionId:permission.id},transaction:tx});
    await sequelize.query(`INSERT INTO tenant.tenant_roles(tenant_id,user_id,role_id) VALUES(:tenantId,:userId,:roleId) ON CONFLICT DO NOTHING`,{replacements:{tenantId:req.tenant!.tenantId,userId:req.auth!.userId,roleId:created[0].id},transaction:tx});
    return created[0];
  }); await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:'tenant.role.created',entityType:'role',entityId:result.id,request:req,metadata:{code:result.code}}); return res.status(201).json({data:result});
  } catch(e){if(e instanceof Error&&e.message==='UNKNOWN_PERMISSION_CODE')return res.status(400).json({error:e.message});return next(e);}
});
tenancyRouter.put('/tenant/:tenantSlug/security/members/:userId/roles', resolveTenantContext, requireRecentMfa, requireTenantPermission('identity.roles.manage'), async (req,res,next) => {
  const parsed=z.object({roleIds:z.array(z.string().uuid()).max(100)}).safeParse(req.body); if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try { const count=await withTenantTransaction(req.tenant!.tenantId,async tx=>{
    const member=await sequelize.query<{user_id:string}>(`SELECT user_id FROM tenant.tenant_memberships WHERE tenant_id=:tenantId AND user_id=:userId AND status='active' FOR UPDATE`,{replacements:{tenantId:req.tenant!.tenantId,userId:req.params.userId},type:QueryTypes.SELECT,transaction:tx});
    if(!member.length)throw new Error('TENANT_MEMBER_NOT_FOUND');
    const allowed=await sequelize.query<{id:string}>(`SELECT DISTINCT r.id FROM identity.roles r JOIN tenant.tenant_roles tr ON tr.role_id=r.id WHERE tr.tenant_id=:tenantId AND r.id IN (:roleIds)`,{replacements:{tenantId:req.tenant!.tenantId,roleIds:parsed.data.roleIds.length?parsed.data.roleIds:['00000000-0000-0000-0000-000000000000']},type:QueryTypes.SELECT,transaction:tx});
    if(allowed.length!==new Set(parsed.data.roleIds).size)throw new Error('ROLE_NOT_AVAILABLE');
    await sequelize.query(`DELETE FROM tenant.tenant_roles WHERE tenant_id=:tenantId AND user_id=:userId`,{replacements:{tenantId:req.tenant!.tenantId,userId:req.params.userId},transaction:tx});
    for(const role of allowed)await sequelize.query(`INSERT INTO tenant.tenant_roles(tenant_id,user_id,role_id) VALUES(:tenantId,:userId,:roleId)`,{replacements:{tenantId:req.tenant!.tenantId,userId:req.params.userId,roleId:role.id},transaction:tx});
    return allowed.length;
  }); await writeAuditEvent({actorUserId:req.auth!.userId,tenantId:req.tenant!.tenantId,eventType:'tenant.member.roles.updated',entityType:'user',entityId:req.params.userId,request:req,metadata:{roleCount:count}});return res.json({data:{assignedRoles:count}});
  }catch(e){if(e instanceof Error&&['TENANT_MEMBER_NOT_FOUND','ROLE_NOT_AVAILABLE'].includes(e.message))return res.status(404).json({error:e.message});return next(e);}
});

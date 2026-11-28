import { Router } from 'express';
import { z } from 'zod';
import { QueryTypes } from 'sequelize';
import { requireAuth, requireRecentMfa } from '../auth/middleware.js';
import { requirePlatformPermission } from './authorization.js';
import { sequelize } from '../db/index.js';
import { createAuditIntegrityP210Repository } from './audit-integrity-p210-repository.mjs';
const repository=createAuditIntegrityP210Repository({db:sequelize as any,queryTypes:{SELECT:QueryTypes.SELECT}});
export const auditIntegrityP210Router=Router();
auditIntegrityP210Router.use(requireAuth);
const tenant=z.string().uuid(), id=z.string().uuid(), reason=z.string().trim().min(12).max(500);
const actor=(req:any,permission:string)=>({tenantId:req.body.tenantId,actorId:req.auth!.userId,permissions:[permission],mfaVerified:true,stepUpAt:req.auth!.mfaVerifiedAt??req.auth!.stepUpAt??new Date().toISOString()});
const wrap=(fn:any)=>(req:any,res:any,next:any)=>Promise.resolve(fn(req,res)).catch(next);
auditIntegrityP210Router.post('/platform/evidence/providers/:providerCode/emergency-controls',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.emergency.manage'),wrap(async(req,res)=>{
 const p=z.object({tenantId:tenant,commandId:id,operation:z.enum(['DISABLE','REENABLE']),targetControlId:id.optional(),scope:z.object({providerCodes:z.array(z.string()),actions:z.array(z.string()).optional()}),expiresAt:z.string().datetime().optional(),reason}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 const data=await repository.requestEmergencyControl({...p.data,providerCode:req.params.providerCode,actor:actor(req,'platform.evidence_audit.emergency.manage')});
 return res.status(202).json({data});
}));
auditIntegrityP210Router.post('/platform/evidence/provider-emergency-controls/:controlId/approve',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.emergency.approve'),wrap(async(req,res)=>{
 const p=z.object({tenantId:tenant,reason}).strict().safeParse(req.body);if(!p.success||!id.safeParse(req.params.controlId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 return res.json({data:await repository.approveEmergencyControl({...p.data,controlId:req.params.controlId,actor:actor(req,'platform.evidence_audit.emergency.approve')})});
}));
auditIntegrityP210Router.get('/platform/evidence/providers/:providerCode/emergency-state',requirePlatformPermission('platform.evidence_audit.emergency.read'),wrap(async(req,res)=>{
 const p=z.object({tenantId:tenant}).safeParse(req.query);if(!p.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 return res.json({data:await repository.providerEmergencyState({tenantId:p.data.tenantId,providerCode:req.params.providerCode})});
}));
auditIntegrityP210Router.put('/platform/evidence/provider-incidents/sla-policy',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.sla.manage'),wrap(async(req,res)=>{
 const p=z.object({tenantId:tenant,severity:z.enum(['LOW','MEDIUM','HIGH','CRITICAL']),acknowledgeSeconds:z.number().int(),mitigateSeconds:z.number().int(),resolveSeconds:z.number().int(),enabled:z.boolean().optional()}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 return res.json({data:await repository.saveSlaPolicy({...p.data,actor:actor(req,'platform.evidence_audit.sla.manage')})});
}));
auditIntegrityP210Router.post('/platform/evidence/provider-incidents/escalations/evaluate',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.sla.manage'),wrap(async(req,res)=>{
 const p=z.object({tenantId:tenant}).strict().safeParse(req.body);if(!p.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 return res.json({data:await repository.evaluateIncidentSla(p.data)});
}));
auditIntegrityP210Router.get('/platform/evidence/provider-incidents/escalations',requirePlatformPermission('platform.evidence_audit.sla.read'),wrap(async(req,res)=>{
 const p=z.object({tenantId:tenant,status:z.enum(['PENDING','DELIVERED','FAILED']).optional(),limit:z.coerce.number().int().min(1).max(100).default(50)}).safeParse(req.query);
 if(!p.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 return res.json({data:await repository.listEscalations({...p.data,status:p.data.status??null})});
}));
auditIntegrityP210Router.post('/platform/evidence/provider-incidents/escalations/:outboxId/receipt',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.sla.manage'),wrap(async(req,res)=>{
 const p=z.object({tenantId:tenant,delivered:z.boolean(),receipt:z.string().min(8).max(240),errorCode:z.string().max(100).optional()}).strict().safeParse(req.body);
 if(!p.success||!id.safeParse(req.params.outboxId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 return res.json({data:await repository.recordEscalationReceipt({...p.data,outboxId:req.params.outboxId})});
}));
auditIntegrityP210Router.post('/platform/evidence/break-glass/grants',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.breakglass.request'),wrap(async(req,res)=>{
 const p=z.object({tenantId:tenant,scope:z.object({providerCodes:z.array(z.string()),actions:z.array(z.string()).optional()}),actions:z.array(z.string()),expiresAt:z.string().datetime(),reason}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 return res.status(201).json({data:await repository.createBreakGlassGrant({...p.data,actor:actor(req,'platform.evidence_audit.breakglass.request')})});
}));
auditIntegrityP210Router.post('/platform/evidence/break-glass/grants/:grantId/approve',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.breakglass.approve'),wrap(async(req,res)=>{
 const p=z.object({tenantId:tenant,reason}).strict().safeParse(req.body);if(!p.success||!id.safeParse(req.params.grantId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 return res.json({data:await repository.approveBreakGlassGrant({...p.data,grantId:req.params.grantId,actor:actor(req,'platform.evidence_audit.breakglass.approve')})});
}));
auditIntegrityP210Router.post('/platform/evidence/break-glass/grants/:grantId/assert',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.breakglass.assert'),wrap(async(req,res)=>{
 const p=z.object({tenantId:tenant,providerCode:z.string().regex(/^[a-z][a-z0-9_-]{1,63}$/),action:z.enum(['provider.read','provider.write','provider.delete','incident.manage','audit.repair']),reason}).strict().safeParse(req.body);
 if(!p.success||!id.safeParse(req.params.grantId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 return res.json({data:await repository.assertBreakGlassGrant({...p.data,grantId:req.params.grantId,actor:actor(req,'platform.evidence_audit.breakglass.assert')})});
}));
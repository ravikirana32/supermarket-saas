import { Router } from 'express';
import { z } from 'zod';
import { QueryTypes } from 'sequelize';
import { requireAuth, requireRecentMfa } from '../auth/middleware.js';
import { requirePlatformPermission } from './authorization.js';
import { sequelize } from '../db/index.js';
import { createAuditIntegrityP209Repository } from './audit-integrity-p209-repository.mjs';

const repository=createAuditIntegrityP209Repository({db:sequelize as any,queryTypes:{SELECT:QueryTypes.SELECT}});
export const auditIntegrityP209Router=Router();
auditIntegrityP209Router.use(requireAuth);
const tenant=z.string().uuid(), command=z.string().uuid(), reason=z.string().trim().min(12).max(500);
const code=z.string().regex(/^[a-z][a-z0-9_-]{1,63}$/);

// Provider inventory omits secret-manager references and secret values.
auditIntegrityP209Router.get('/platform/evidence/providers',requirePlatformPermission('platform.evidence_audit.provider.read'),async(req,res,next)=>{
 const p=z.object({tenantId:tenant,limit:z.coerce.number().int().min(1).max(100).default(25)}).safeParse(req.query);
 if(!p.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{return res.json({data:await repository.listProviders(p.data)});}catch(e){return next(e);}
});
auditIntegrityP209Router.post('/platform/evidence/providers',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.provider.register'),async(req,res,next)=>{
 const p=z.object({tenantId:tenant,commandId:command,providerCode:code,displayName:z.string().trim().min(2).max(120),endpointOrigin:z.string().url().max(300),secretReference:z.string().min(12).max(320),certificationId:tenant,reason}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{return res.status(201).json({data:await repository.registerProvider({...p.data,actorId:req.auth!.userId})});}catch(e){return next(e);}
});
auditIntegrityP209Router.post('/platform/evidence/providers/:providerCode/approve',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.provider.approve'),async(req,res,next)=>{
 const p=z.object({tenantId:tenant,commandId:command,expectedRevision:z.number().int().positive(),reason}).safeParse(req.body);
 if(!p.success||!code.safeParse(req.params.providerCode).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{return res.json({data:await repository.approveProvider({...p.data,providerCode:req.params.providerCode,actorId:req.auth!.userId})});}catch(e){return next(e);}
});
auditIntegrityP209Router.post('/platform/evidence/providers/:providerCode/rotations',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.provider.rotate'),async(req,res,next)=>{
 const p=z.object({tenantId:tenant,commandId:command,expectedRevision:z.number().int().positive(),secretReference:z.string().min(12).max(320),reason}).strict().safeParse(req.body);
 if(!p.success||!code.safeParse(req.params.providerCode).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{return res.status(202).json({data:await repository.requestRotation({...p.data,providerCode:req.params.providerCode,actorId:req.auth!.userId})});}catch(e){return next(e);}
});
auditIntegrityP209Router.post('/platform/evidence/providers/:providerCode/rotations/activate',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.provider.rotate'),async(req,res,next)=>{
 const p=z.object({tenantId:tenant,commandId:command,expectedRevision:z.number().int().positive(),reason}).safeParse(req.body);
 if(!p.success||!code.safeParse(req.params.providerCode).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{return res.json({data:await repository.activateRotation({...p.data,providerCode:req.params.providerCode,actorId:req.auth!.userId})});}catch(e){return next(e);}
});
auditIntegrityP209Router.post('/platform/evidence/providers/:providerCode/revoke',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.provider.revoke'),async(req,res,next)=>{
 const p=z.object({tenantId:tenant,commandId:command,expectedRevision:z.number().int().positive(),reason}).safeParse(req.body);
 if(!p.success||!code.safeParse(req.params.providerCode).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{return res.json({data:await repository.revokeProvider({...p.data,providerCode:req.params.providerCode,actorId:req.auth!.userId})});}catch(e){return next(e);}
});
auditIntegrityP209Router.get('/platform/evidence/provider-incidents',requirePlatformPermission('platform.evidence_audit.incident.read'),async(req,res,next)=>{
 const p=z.object({tenantId:tenant,limit:z.coerce.number().int().min(1).max(100).default(25),status:z.enum(['OPEN','ACKNOWLEDGED','MITIGATING','RESOLVED','CLOSED']).optional()}).safeParse(req.query);
 if(!p.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{return res.json({data:await repository.listIncidents(p.data)});}catch(e){return next(e);}
});
auditIntegrityP209Router.post('/platform/evidence/provider-incidents',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.incident.manage'),async(req,res,next)=>{
 const p=z.object({tenantId:tenant,commandId:command,idempotencyKey:z.string().min(8).max(240),source:z.enum(['AUDIT_WORKER','AUDIT_OUTBOX','AUDIT_INTEGRITY','PROVIDER','MANUAL']),signalCode:z.string().regex(/^[A-Z0-9_:-]{2,80}$/),severity:z.enum(['LOW','MEDIUM','HIGH','CRITICAL']),sourceReference:z.string().max(180).optional(),summary:z.string().trim().min(8).max(500),reason}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{return res.status(201).json({data:await repository.reportIncident({...p.data,actorId:req.auth!.userId})});}catch(e){return next(e);}
});
auditIntegrityP209Router.post('/platform/evidence/provider-incidents/evaluate',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.incident.manage'),async(req,res,next)=>{
 const p=z.object({tenantId:tenant}).strict().safeParse(req.body);
 if(!p.success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{return res.json({data:await repository.evaluateOperationalSignals({...p.data,actorId:req.auth!.userId})});}catch(e){return next(e);}
});
auditIntegrityP209Router.post('/platform/evidence/provider-incidents/:incidentId/transition',requireRecentMfa,requirePlatformPermission('platform.evidence_audit.incident.manage'),async(req,res,next)=>{
 const p=z.object({tenantId:tenant,commandId:command,expectedRevision:z.number().int().positive(),nextStatus:z.enum(['ACKNOWLEDGED','MITIGATING','RESOLVED','CLOSED']),reason}).safeParse(req.body);
 if(!p.success||!z.string().uuid().safeParse(req.params.incidentId).success)return res.status(400).json({error:'VALIDATION_ERROR'});
 try{return res.json({data:await repository.transitionIncident({...p.data,incidentId:req.params.incidentId,actorId:req.auth!.userId})});}catch(e){return next(e);}
});

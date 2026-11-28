import { Router } from 'express';
import { z } from 'zod';
import { QueryTypes } from 'sequelize';
import { requireAuth } from '../auth/middleware.js';
import { requirePlatformPermission } from './authorization.js';
import { sequelize } from '../db/index.js';
import { createAuditIntegrityP208Repository } from './audit-integrity-p208-repository.mjs';

const repository=createAuditIntegrityP208Repository({db:sequelize as any,queryTypes:{SELECT:QueryTypes.SELECT}});
export const auditIntegrityP208Router=Router();
auditIntegrityP208Router.use(requireAuth);

auditIntegrityP208Router.get('/platform/evidence/provider-certifications',requirePlatformPermission('platform.evidence_audit.provider.read'),async(req,res,next)=>{
  const parsed=z.object({tenantId:z.string().uuid(),limit:z.coerce.number().int().min(1).max(100).default(25)}).safeParse(req.query);
  if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try{return res.json({data:await repository.listProviderCertifications(parsed.data)});}catch(error){return next(error);}
});

auditIntegrityP208Router.get('/platform/evidence/audit-worker-health',requirePlatformPermission('platform.evidence_audit.worker.read'),async(req,res,next)=>{
  const parsed=z.object({tenantId:z.string().uuid(),staleAfterSeconds:z.coerce.number().int().min(15).max(3600).default(90)}).safeParse(req.query);
  if(!parsed.success)return res.status(400).json({error:'VALIDATION_ERROR'});
  try{return res.json({data:await repository.listWorkerHeartbeats(parsed.data)});}catch(error){return next(error);}
});

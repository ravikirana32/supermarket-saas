import { Router } from "express";
import { z } from "zod";
import { QueryTypes } from "sequelize";
import { requireAuth } from "../auth/middleware.js";
import { requirePlatformPermission } from "./authorization.js";
import { sequelize } from "../db/index.js";
import { createAuditIntegrityP212Repository } from "./audit-integrity-p212-repository.mjs";
const repository=createAuditIntegrityP212Repository({db:sequelize as any,queryTypes:{SELECT:QueryTypes.SELECT}});
export const auditIntegrityP212Router=Router();
auditIntegrityP212Router.use(requireAuth);
auditIntegrityP212Router.get("/platform/evidence/providers/:providerCode/operation-history",requirePlatformPermission("platform.evidence_audit.provider.operation_history.read"),async(req,res,next)=>{
 const p=z.object({tenantId:z.string().uuid(),limit:z.coerce.number().int().min(1).max(100).default(25)}).safeParse(req.query);
 if(!p.success||!/^[a-z][a-z0-9_-]{1,63}$/.test(req.params.providerCode))return res.status(400).json({error:"VALIDATION_ERROR"});
 try{return res.json({data:await repository.listOperationHistory({...p.data,providerCode:req.params.providerCode})});}catch(error){return next(error);}
});

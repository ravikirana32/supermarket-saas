import { Router } from "express";
import { z } from "zod";
import { QueryTypes } from "sequelize";
import { requireAuth } from "../auth/middleware.js";
import { requirePlatformPermission } from "./authorization.js";
import { sequelize } from "../db/index.js";
import { createProviderOperationalReadinessP219Repository } from "./provider-operational-readiness-p219-repository.mjs";
const repository=createProviderOperationalReadinessP219Repository({db:sequelize as any,queryTypes:{SELECT:QueryTypes.SELECT}});
export const auditIntegrityP219Router=Router();
auditIntegrityP219Router.use(requireAuth);
auditIntegrityP219Router.get("/platform/evidence/providers/:providerCode/readiness",requirePlatformPermission("platform.evidence_audit.provider.readiness.read"),async(req,res,next)=>{
 const p=z.object({tenantId:z.string().uuid()}).safeParse(req.query);
 if(!p.success||!/^[a-z][a-z0-9_-]{1,63}$/.test(req.params.providerCode))return res.status(400).json({error:"VALIDATION_ERROR"});
 try{return res.json({data:await repository.getReadiness({...p.data,providerCode:req.params.providerCode})});}catch(error){return next(error);}
});

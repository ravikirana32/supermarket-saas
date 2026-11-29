import fs from "node:fs";import path from "node:path";import {fileURLToPath} from "node:url";
const SERVICES=["api","storefront","superadmin"];
const DIGEST=/^[a-z0-9./_-]+@sha256:[a-f0-9]{64}$/i;
export function validateRollbackPlan(plan){
 const errors=[];
 if(!plan||plan.schemaVersion!==1)errors.push("ROLLBACK_PLAN_SCHEMA_INVALID");
 if(!plan?.changeId||typeof plan.changeId!=="string")errors.push("ROLLBACK_CHANGE_ID_MISSING");
 for(const service of SERVICES){
  if(!DIGEST.test(plan?.currentImages?.[service]??""))errors.push("CURRENT_IMAGE_DIGEST_INVALID:"+service);
  if(!DIGEST.test(plan?.rollbackImages?.[service]??""))errors.push("ROLLBACK_IMAGE_DIGEST_INVALID:"+service);
  if(plan?.currentImages?.[service]===plan?.rollbackImages?.[service])errors.push("ROLLBACK_IMAGE_NOT_DISTINCT:"+service);
 }
 if(plan?.database?.strategy!=="backward-compatible"&&plan?.database?.strategy!=="restore-from-verified-backup")errors.push("DATABASE_ROLLBACK_STRATEGY_INVALID");
 if(plan?.database?.strategy==="restore-from-verified-backup"&&plan?.database?.backupEvidenceVerified!==true)errors.push("DATABASE_BACKUP_EVIDENCE_NOT_VERIFIED");
 if(plan?.healthGate?.rollbackTrigger!=="failed-readiness-or-smoke")errors.push("ROLLBACK_TRIGGER_NOT_DEFINED");
 if(!Number.isInteger(plan?.healthGate?.observationSeconds)||plan.healthGate.observationSeconds<30||plan.healthGate.observationSeconds>3600)errors.push("ROLLBACK_OBSERVATION_WINDOW_INVALID");
 if(!plan?.operator||!plan?.independentApprover||plan.operator===plan.independentApprover)errors.push("INDEPENDENT_ROLLBACK_APPROVER_REQUIRED");
 if(plan?.approval?.status!=="APPROVED"||!Number.isFinite(Date.parse(plan?.approval?.approvedAt??"")))errors.push("ROLLBACK_APPROVAL_INVALID");
 return {phase:"P246",valid:errors.length===0,errors};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{const file=process.argv[2];if(!file)throw Error("ROLLBACK_PLAN_FILE_REQUIRED");const r=validateRollbackPlan(JSON.parse(fs.readFileSync(file,"utf8")));console.log(JSON.stringify(r,null,2));if(!r.valid)process.exitCode=1;}catch(e){console.error("P246_ROLLBACK_PLAN_ERROR",e.message);process.exitCode=1;}}

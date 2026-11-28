import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
export const REQUIRED_RUNTIME_CHECKS=["databaseMigrationLedger","backendBuild","backendTests","frontendBuilds","mobileExport","apiHttpSmoke","tenantRlsIsolation","businessWorkflowE2E","performanceLoad","backupRestore","independentSecurityReview","stagingDeployment","productionRollbackDrill"];
const REQUIRED_FILES=["scripts/p220-provider-governance-release-gate.mjs","scripts/p221-ci-contract.test.mjs","scripts/p222-migration-inventory.mjs","scripts/p223-api-route-inventory.mjs","scripts/p224-frontend-artifact-smoke.mjs","scripts/p226-business-workflow-contract.mjs","scripts/p227-http-load-harness.mjs","scripts/postgres-backup.mjs","scripts/p229-deployment-preflight.mjs",".github/workflows/quality-gates.yml",".github/workflows/deployment-preflight.yml","docker-compose.production.yml","release-evidence/P230-release-evidence.json","docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md"];
export function validateEvidenceReference(value,root=process.cwd()){
 if(typeof value!=="string"||!value.trim()||/\s/.test(value))return {valid:false,reason:"EMPTY_OR_WHITESPACE"};
 if(/^https:\/\//i.test(value)){
  try{const u=new URL(value);return u.hostname&&!u.username&&!u.password?{valid:true,kind:"https"}:{valid:false,reason:"INVALID_HTTPS_REFERENCE"};}catch{return {valid:false,reason:"INVALID_HTTPS_REFERENCE"};}
 }
 if(/^artifact:\/\/[A-Za-z0-9._/-]+$/.test(value))return {valid:true,kind:"artifact"};
 if(value.startsWith("release-evidence/")){
  const resolved=path.resolve(root,value),base=path.resolve(root,"release-evidence")+path.sep;
  if(!resolved.startsWith(base))return {valid:false,reason:"EVIDENCE_PATH_TRAVERSAL"};
  return fs.existsSync(resolved)&&fs.statSync(resolved).isFile()?{valid:true,kind:"repository-file"}:{valid:false,reason:"EVIDENCE_FILE_MISSING"};
 }
 return {valid:false,reason:"UNSUPPORTED_EVIDENCE_REFERENCE"};
}
export function evaluateFinalRelease(evidence,root=process.cwd()){
 const blockers=[],missingFiles=REQUIRED_FILES.filter(file=>!fs.existsSync(path.join(root,file)));
 if(missingFiles.length)blockers.push(...missingFiles.map(file=>"REQUIRED_FILE_MISSING:"+file));
 if(!evidence||evidence.schemaVersion!==1)blockers.push("RELEASE_EVIDENCE_SCHEMA_INVALID");
 for(const key of REQUIRED_RUNTIME_CHECKS){
  const check=evidence?.runtimeChecks?.[key],status=check?.status;
  if(status!=="PASS")blockers.push(`RUNTIME_CHECK_NOT_PASSED:${key}:${status??"MISSING"}`);
  if(status==="PASS"){
   if(!check.evidenceRef)blockers.push(`RUNTIME_EVIDENCE_REFERENCE_MISSING:${key}`);
   else if(!validateEvidenceReference(check.evidenceRef,root).valid)blockers.push(`RUNTIME_EVIDENCE_REFERENCE_INVALID:${key}`);
  }
 }
 const gaps=evidence?.gapReview??{};
 if(!Number.isInteger(gaps.criticalHighOpenGaps)||gaps.criticalHighOpenGaps!==0)blockers.push("CRITICAL_HIGH_GAP_COUNT_NOT_ZERO_OR_UNVERIFIED");
 if(gaps.allOpenPartialDeferredReviewed!==true)blockers.push("OPEN_PARTIAL_DEFERRED_GAPS_NOT_REVIEWED");
 if(evidence?.dependencyLockfile?.status!=="APPROVED"||! /^[a-f0-9]{40}$/i.test(evidence.dependencyLockfile?.commit??""))blockers.push("DEPENDENCY_LOCKFILE_NOT_APPROVED_AND_COMMITTED");
 if(evidence?.imageProvenance?.status!=="VERIFIED"||!["api","storefront","superadmin"].every(k=>/@sha256:[a-f0-9]{64}$/i.test(evidence.imageProvenance?.images?.[k]??"")))blockers.push("IMMUTABLE_IMAGE_PROVENANCE_NOT_VERIFIED");
 const approval=evidence?.productionApproval??{};
 if(approval.status!=="APPROVED"||!approval.approver||!approval.approvedAt||!Number.isFinite(Date.parse(approval.approvedAt)))blockers.push("PRODUCTION_APPROVAL_MISSING_OR_INVALID");
 if(approval.status==="APPROVED"&&approval.approver===approval.implementer)blockers.push("PRODUCTION_APPROVAL_REQUIRES_INDEPENDENT_APPROVER");
 const unique=[...new Set(blockers)];
 return {phase:"P230",decision:unique.length?"RELEASE_BLOCKED":"RELEASE_APPROVED",productionEnabled:false,blockerCount:unique.length,blockers:unique,requiredRuntimeChecks:REQUIRED_RUNTIME_CHECKS.length,passedRuntimeChecks:REQUIRED_RUNTIME_CHECKS.filter(k=>evidence?.runtimeChecks?.[k]?.status==="PASS").length,missingFiles,gapReview:gaps,generatedAt:new Date().toISOString()};
}
export function loadReleaseEvidence(root=process.cwd(),file="release-evidence/P230-release-evidence.json"){return JSON.parse(fs.readFileSync(path.join(root,file),"utf8"));}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const evidence=loadReleaseEvidence(process.cwd(),process.env.P230_EVIDENCE_FILE??"release-evidence/P230-release-evidence.json"),report=evaluateFinalRelease(evidence);const json=JSON.stringify(report,null,2);console.log(json);if(process.env.P230_REPORT_PATH)fs.writeFileSync(process.env.P230_REPORT_PATH,json+"\n",{mode:0o600});if(process.argv.includes("--strict")&&report.decision!=="RELEASE_APPROVED")process.exitCode=1;}
 catch(error){console.error("P230_RELEASE_GATE_ERROR",error.message);process.exitCode=1;}
}

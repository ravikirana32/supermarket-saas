import fs from "node:fs";
import path from "node:path";
export const REQUIRED_RUNTIME_CHECKS=["databaseMigrationLedger","backendBuild","backendTests","frontendBuilds","mobileExport","apiHttpSmoke","tenantRlsIsolation","businessWorkflowE2E","performanceLoad","backupRestore","independentSecurityReview","stagingDeployment","productionRollbackDrill"];
const REQUIRED_FILES=["scripts/p220-provider-governance-release-gate.mjs","scripts/p221-ci-contract.test.mjs","scripts/p222-migration-inventory.mjs","scripts/p223-api-route-inventory.mjs","scripts/p224-frontend-artifact-smoke.mjs","scripts/p226-business-workflow-contract.mjs","scripts/p227-http-load-harness.mjs","scripts/postgres-backup.mjs","scripts/p229-deployment-preflight.mjs",".github/workflows/quality-gates.yml",".github/workflows/deployment-preflight.yml","docker-compose.production.yml","release-evidence/P230-release-evidence.json","docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md"];
export function evaluateFinalRelease(evidence,root=process.cwd()){
 const blockers=[],missingFiles=REQUIRED_FILES.filter(file=>!fs.existsSync(path.join(root,file)));
 if(missingFiles.length)blockers.push(...missingFiles.map(file=>"REQUIRED_FILE_MISSING:"+file));
 if(!evidence||evidence.schemaVersion!==1)blockers.push("RELEASE_EVIDENCE_SCHEMA_INVALID");
 for(const key of REQUIRED_RUNTIME_CHECKS){const status=evidence?.runtimeChecks?.[key]?.status;if(status!=="PASS")blockers.push(`RUNTIME_CHECK_NOT_PASSED:${key}:${status??"MISSING"}`);if(status==="PASS"&&!evidence.runtimeChecks[key].evidenceRef)blockers.push(`RUNTIME_EVIDENCE_REFERENCE_MISSING:${key}`);}
 const gaps=evidence?.gapReview??{};
 if(gaps.criticalHighOpenGaps!==0)blockers.push("CRITICAL_HIGH_GAP_COUNT_NOT_ZERO_OR_UNVERIFIED");
 if(gaps.allOpenPartialDeferredReviewed!==true)blockers.push("OPEN_PARTIAL_DEFERRED_GAPS_NOT_REVIEWED");
 if(evidence?.dependencyLockfile?.status!=="APPROVED"||!evidence.dependencyLockfile?.commit)blockers.push("DEPENDENCY_LOCKFILE_NOT_APPROVED_AND_COMMITTED");
 if(evidence?.imageProvenance?.status!=="VERIFIED"||!["api","storefront","superadmin"].every(k=>/@sha256:[a-f0-9]{64}$/i.test(evidence.imageProvenance?.images?.[k]??"")))blockers.push("IMMUTABLE_IMAGE_PROVENANCE_NOT_VERIFIED");
 if(evidence?.productionApproval?.status!=="APPROVED"||!evidence.productionApproval?.approver||!evidence.productionApproval?.approvedAt)blockers.push("PRODUCTION_APPROVAL_MISSING");
 if(evidence?.productionApproval?.status==="APPROVED"&&evidence.productionApproval?.approver===evidence.productionApproval?.implementer)blockers.push("PRODUCTION_APPROVAL_REQUIRES_INDEPENDENT_APPROVER");
 const unique=[...new Set(blockers)];
 return {phase:"P230",decision:unique.length?"RELEASE_BLOCKED":"RELEASE_APPROVED",productionEnabled:false,blockerCount:unique.length,blockers:unique,requiredRuntimeChecks:REQUIRED_RUNTIME_CHECKS.length,passedRuntimeChecks:REQUIRED_RUNTIME_CHECKS.filter(k=>evidence?.runtimeChecks?.[k]?.status==="PASS").length,missingFiles,gapReview:gaps,generatedAt:new Date().toISOString()};
}
export function loadReleaseEvidence(root=process.cwd(),file="release-evidence/P230-release-evidence.json"){return JSON.parse(fs.readFileSync(path.join(root,file),"utf8"));}
if(process.argv[1]&&path.resolve(process.argv[1])===path.resolve(new URL(import.meta.url).pathname)){
 try{const evidence=loadReleaseEvidence(process.cwd(),process.env.P230_EVIDENCE_FILE??"release-evidence/P230-release-evidence.json"),report=evaluateFinalRelease(evidence);const json=JSON.stringify(report,null,2);console.log(json);if(process.env.P230_REPORT_PATH)fs.writeFileSync(process.env.P230_REPORT_PATH,json+"\n",{mode:0o600});if(process.argv.includes("--strict")&&report.decision!=="RELEASE_APPROVED")process.exitCode=1;}
 catch(error){console.error("P230_RELEASE_GATE_ERROR",error.message);process.exitCode=1;}
}

import fs from "node:fs";import path from "node:path";import {fileURLToPath} from "node:url";
import {evaluateFinalRelease,loadReleaseEvidence} from "./p230-final-release-gate.mjs";
import {auditLockfile} from "./p240-lockfile-reproducibility.mjs";
import {auditMigrationIntegrity} from "./p237-migration-integrity.mjs";
import {auditSecurityPosture} from "./p243-security-posture-audit.mjs";
import {reconcileGapRegister} from "./p249-gap-register-reconciliation.mjs";
import {buildFrontendArtifactReport} from "./p224-frontend-artifact-smoke.mjs";

function capture(name,fn){
 try{const result=fn();return {name,status:result.valid===true||result.failed===0?"PASS":"FAIL",details:result};}
 catch(error){return {name,status:"NOT_RUN",reason:String(error.message)};}
}
export function buildReleaseReadinessScorecard(root=process.cwd()){
 const checks=[];
 checks.push(capture("dependency-lockfile",()=>auditLockfile(root)));
 checks.push(capture("migration-inventory",()=>auditMigrationIntegrity(root)));
 checks.push(capture("security-configuration",()=>auditSecurityPosture(root)));
 checks.push(capture("frontend-build-artifacts",()=>buildFrontendArtifactReport(root)));
 const gapCheck=capture("master-gap-register",()=>reconcileGapRegister(fs.readFileSync(path.join(root,"docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md"),"utf8")));
 let release;
 try{release=evaluateFinalRelease(loadReleaseEvidence(root),root);checks.push({name:"P230-final-release-gate",status:release.decision==="RELEASE_APPROVED"?"PASS":"FAIL",details:release});}
 catch(error){checks.push({name:"P230-final-release-gate",status:"FAIL",reason:String(error.message)});}
 checks.push(gapCheck);
 const gaps=gapCheck.details??null;
 const blockers=[];
 for(const check of checks)if(check.status!=="PASS")blockers.push(check.name+":"+check.status);
 if(gaps?.unclassifiedReferenceCount)blockers.push("GAP_REGISTER_UNCLASSIFIED_REFERENCES:"+gaps.unclassifiedReferenceCount);
 if(release?.decision!=="RELEASE_APPROVED")blockers.push(...(release?.blockers??["P230_RELEASE_EVIDENCE_UNAVAILABLE"]));
 const statusCounts=gaps?.counts??null;
 return {
  phase:"P250",
  decision:blockers.length?"RELEASE_BLOCKED":"RELEASE_APPROVED",
  productionEnabled:false,
  sourceCommit:process.env.GITHUB_SHA??null,
  checks,
  gapRegister:gaps?{classified:gaps.uniqueClassifiedGaps,counts:statusCounts,outstanding:gaps.outstanding,unclassifiedReferences:gaps.unclassifiedReferenceCount,summaryDrift:gaps.summaryDrift}:null,
  blockerCount:new Set(blockers).size,
  blockers:[...new Set(blockers)],
  generatedAt:new Date().toISOString()
 };
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2),i=args.indexOf("--output"),report=buildReleaseReadinessScorecard();
 const json=JSON.stringify(report,null,2);console.log(json);
 if(i>=0&&args[i+1]){fs.mkdirSync(path.dirname(path.resolve(args[i+1])),{recursive:true});fs.writeFileSync(path.resolve(args[i+1]),json+"\n",{mode:0o600});}
 if(args.includes("--strict")&&report.decision!=="RELEASE_APPROVED")process.exitCode=1;
}

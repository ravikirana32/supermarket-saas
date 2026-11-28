#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const exists=p=>fs.existsSync(path.join(root,p));
const hash=p=>crypto.createHash("sha256").update(fs.readFileSync(path.join(root,p))).digest("hex");
const errors=[],warnings=[];
const inventoryPath="artifacts/p182-dependency-review-inventory.json";
const p182TemplatePath="artifacts/p185-p182-dependency-approval-template.json";
const p180TemplatePath="artifacts/p185-p180-lockfile-approval-template.json";
const inventory=read(inventoryPath);
const p182Template=read(p182TemplatePath);
const p180Template=read(p180TemplatePath);
const expected=inventory.sharedDependencySpecDrifts??[];
const inventoryDigest=hash(inventoryPath);
const validTimestamp=value=>typeof value==="string"&&!Number.isNaN(Date.parse(value))&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value);
if(p182Template.reviewStatus!=="PENDING_OWNER_REVIEW") errors.push("P182 template must remain explicitly pending");
if(p182Template.inventorySha256!==inventory.inventorySha256) errors.push("P182 template inventory semantic digest is stale");
if(p182Template.inventoryFileSha256!==inventoryDigest) errors.push("P182 template inventory file digest is stale");
if(!Array.isArray(p182Template.decisions)) errors.push("P182 template decisions must be an array");
const templateRows=new Map((p182Template.decisions??[]).map(x=>[x.package,x]));
for(const drift of expected){
 const row=templateRows.get(drift.name);
 if(!row){errors.push(`P182 template missing ${drift.name}`);continue;}
 if(row.action!==""||row.decision!==""||row.selectedSpec!=="") warnings.push(`${drift.name}: owner decision remains blank`);
 const expectedWorkspaces=[...new Set(drift.declarations.map(x=>x.package))].sort();
 const actual=drift.declarations.map(x=>x.package).filter(Boolean);
 if(new Set(actual).size!==expectedWorkspaces.length) errors.push(`${drift.name}: source inventory repeats a workspace declaration`);
}
if(templateRows.size!==expected.length||expected.some(x=>!templateRows.has(x.name))) errors.push("P182 template must contain exactly the current dependency drift set");
if(p180Template.reviewStatus!=="PENDING_OWNER_REVIEW") errors.push("P180 template must remain explicitly pending");
if(p180Template.packageManager!=="pnpm@10.0.0") errors.push("P180 template package manager pin is incorrect");
if(!Array.isArray(p180Template.reviewedDependencyDifferences)) errors.push("P180 review rows must be an array");
const reviewNames=new Set((p180Template.reviewedDependencyDifferences??[]).map(x=>x.package));
if(reviewNames.size!==expected.length||expected.some(x=>!reviewNames.has(x.name))) errors.push("P180 template must cover exactly the current dependency drift set");
for(const key of ["securityReview","lifecycleScriptsReview","licenseReview","rollbackPlanConfirmed"])
 if(p180Template[key]!==false) errors.push(`P180 ${key} must remain false until completed by owner`);
const liveP182=spawnSync(process.execPath,[path.join(root,"scripts/p182-validate-dependency-review.mjs")],{cwd:root,encoding:"utf8"});
let p182Status="ERROR";try{p182Status=JSON.parse(liveP182.stdout).status}catch{}
const liveP180=spawnSync(process.execPath,[path.join(root,"scripts/p180-lockfile-approval-evidence.mjs")],{cwd:root,encoding:"utf8"});
let p180Status="ERROR";try{p180Status=JSON.parse(liveP180.stdout).status}catch{}
const lockPresent=exists("pnpm-lock.yaml");
const report={
 phase:"P187",generatedAt:new Date().toISOString(),
 status:errors.length?"INVALID_TEMPLATES":(p182Status==="PASS"&&p180Status==="PASS"?"APPROVALS_COMPLETE":"OWNER_APPROVAL_REQUIRED"),
 inventory:{semanticSha256:inventory.inventorySha256,fileSha256:inventoryDigest,driftCount:expected.length},
 p182:{templateStatus:p182Template.reviewStatus,templateRows:p182Template.decisions?.length??0,validatorStatus:p182Status,inventoryFileSha256:p182Template.inventoryFileSha256,inventoryFileDigestBound:p182Template.inventoryFileSha256===inventoryDigest},
 p180:{templateStatus:p180Template.reviewStatus,templateRows:p180Template.reviewedDependencyDifferences?.length??0,validatorStatus:p180Status,lockfilePresent:lockPresent},
 warnings,errors,
 gates:{ownerDependencyApproval:p182Status==="PASS",realLockfile:lockPresent,ownerLockfileApproval:p180Status==="PASS",registryResolutionPerformed:false,installationPerformed:false,buildsPerformed:false},
 nextAction:errors.length?"Repair template/inventory drift before owner review.":p182Status!=="PASS"?"Owner completes the P182 decision template and runs its validator.":!lockPresent?"After registry authorization, generate and review a real lockfile.":p180Status!=="PASS"?"Owner completes P180 review against the exact lockfile hash.":"Run P183/P186 readiness and then P181 frozen install/build gates.",
 safety:"Integrity audit only; never grants approval, accesses a registry, creates a lockfile, installs dependencies or runs builds."
};
fs.writeFileSync(path.join(root,"artifacts/p187-approval-evidence-integrity.json"),JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify(report,null,2));
process.exit(errors.length?1:(report.status==="APPROVALS_COMPLETE"?0:2));

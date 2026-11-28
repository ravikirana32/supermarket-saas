#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const inventoryPath=path.join(root,"artifacts/p182-dependency-review-inventory.json");
const approvalPath=path.join(root,"artifacts/p182-dependency-review-approval.json");
const validator=path.join(root,"scripts/p182-validate-dependency-review.mjs");
const lockApprovalPath=path.join(root,"artifacts/p180-lockfile-approval-evidence.json");
const lockPath=path.join(root,"pnpm-lock.yaml");
const lockValidator=path.join(root,"scripts/p180-lockfile-approval-evidence.mjs");
if(fs.existsSync(approvalPath)||fs.existsSync(lockApprovalPath)||fs.existsSync(lockPath)) throw new Error("Refusing to overwrite real owner approval evidence or lockfile.");
const inventory=JSON.parse(fs.readFileSync(inventoryPath,"utf8"));
const inventoryFileSha256=crypto.createHash("sha256").update(fs.readFileSync(inventoryPath)).digest("hex");
const run=()=>spawnSync(process.execPath,[validator],{cwd:root,encoding:"utf8"});
const makeApproval=()=>({
 reviewStatus:"approved",reviewedBy:"P188 TEST FIXTURE ONLY",reviewedAt:"2026-11-27T00:00:00Z",changeReference:"P188-LOCAL-VALIDATOR-TEST",
 inventorySha256:inventory.inventorySha256,inventoryFileSha256,
 decisions:inventory.sharedDependencySpecDrifts.map((drift,index)=>({
  package:drift.name,
  action:index%2===0?"align":"retain-with-rationale",
  decision:"P188 automated validator regression fixture; not a real approval.",
  selectedSpec:index%2===0?drift.distinctSpecs[0]:"",
  workspaceRationale:index%2===0?[]:[...new Set(drift.declarations.map(x=>x.package))].sort().map(workspace=>({workspace,rationale:"P188 fixture only; not a real approval."}))
 }))
});
const cases=[];
const runLock=()=>spawnSync(process.execPath,[lockValidator],{cwd:root,encoding:"utf8"});
const makeLockApproval=lockfileSha256=>({
 schemaVersion:1,reviewedBy:"P188 TEST FIXTURE ONLY",reviewedAt:"2026-11-27T00:00:00Z",changeReference:"P188-LOCAL-VALIDATOR-TEST",
 packageManager:"pnpm@10.0.0",registryOrigin:"https://registry.npmjs.org",lockfileSha256,reviewStatus:"approved",
 reviewedDependencyDifferences:inventory.sharedDependencySpecDrifts.map(x=>({package:x.name,decision:"P188 fixture only; not a real approval."})),
 securityReview:true,lifecycleScriptsReview:true,licenseReview:true,rollbackPlanConfirmed:true
});
try{
 fs.writeFileSync(approvalPath,JSON.stringify(makeApproval(),null,2));
 let r=run();cases.push(["valid fixture with exact workspace rationales passes",r.status===0]);
 let a=JSON.parse(fs.readFileSync(approvalPath,"utf8"));
 const retain=a.decisions.find(x=>x.action==="retain-with-rationale");
 retain.workspaceRationale.pop();fs.writeFileSync(approvalPath,JSON.stringify(a));
 r=run();cases.push(["missing affected workspace rationale is rejected",r.status!==0]);
 a=makeApproval();const retain2=a.decisions.find(x=>x.action==="retain-with-rationale");
 retain2.workspaceRationale.push({...retain2.workspaceRationale[0]});fs.writeFileSync(approvalPath,JSON.stringify(a));
 r=run();cases.push(["duplicate workspace rationale is rejected",r.status!==0]);
 a=makeApproval();a.decisions.find(x=>x.action==="retain-with-rationale").workspaceRationale.push({workspace:"@supermarket/not-a-workspace",rationale:"invalid fixture"});
 fs.writeFileSync(approvalPath,JSON.stringify(a));
 r=run();cases.push(["unexpected workspace rationale is rejected",r.status!==0]);
 a=makeApproval();a.decisions[0].selectedSpec="^0.0.0";fs.writeFileSync(approvalPath,JSON.stringify(a));
 r=run();cases.push(["unlisted aligned spec is rejected",r.status!==0]);
 a=makeApproval();a.decisions.push({...a.decisions[0]});fs.writeFileSync(approvalPath,JSON.stringify(a));
 r=run();cases.push(["duplicate dependency decision is rejected",r.status!==0]);
 // P180 validator regression uses a disposable fake lockfile and test-only evidence.
 const fakeLock="lockfileVersion: '9.0'\\nsettings:\\n  autoInstallPeers: true\\n";
 fs.writeFileSync(lockPath,fakeLock);
 const lockHash=crypto.createHash("sha256").update(fs.readFileSync(lockPath)).digest("hex");
 const fixtureEvidence=makeLockApproval(lockHash);
 fs.writeFileSync(lockApprovalPath,JSON.stringify(fixtureEvidence));
 let lr=runLock();cases.push(["valid P180 fixture with exact five-drift coverage passes",lr.status===0]);
 let la=makeLockApproval(lockHash);la.reviewedDependencyDifferences.pop();fs.writeFileSync(lockApprovalPath,JSON.stringify(la));
 lr=runLock();cases.push(["P180 missing dependency review row is rejected",lr.status!==0]);
 la=makeLockApproval(lockHash);la.reviewedAt="2026-11-27";fs.writeFileSync(lockApprovalPath,JSON.stringify(la));
 lr=runLock();cases.push(["P180 date without timezone-qualified timestamp is rejected",lr.status!==0]);
 la=makeLockApproval(lockHash);la.registryOrigin="https://registry.npmjs.org/path";fs.writeFileSync(lockApprovalPath,JSON.stringify(la));
 lr=runLock();cases.push(["P180 registry path is rejected",lr.status!==0]);
 la=makeLockApproval("0".repeat(64));fs.writeFileSync(lockApprovalPath,JSON.stringify(la));
 lr=runLock();cases.push(["P180 lockfile hash mismatch is rejected",lr.status!==0]);
 la=makeLockApproval(lockHash);la.reviewedDependencyDifferences.push({...la.reviewedDependencyDifferences[0]});fs.writeFileSync(lockApprovalPath,JSON.stringify(la));
 lr=runLock();cases.push(["P180 duplicate dependency review row is rejected",lr.status!==0]);
} finally {
 for(const p of [approvalPath,lockApprovalPath,lockPath]){try{fs.unlinkSync(p)}catch{}}
}
for(const [name,ok] of cases)console.log(`${ok?"PASS":"FAIL"} ${name}`);
const failed=cases.filter(x=>!x[1]).length;
console.log(`P188 validator regression: ${cases.length-failed}/${cases.length} PASS`);
process.exit(failed?1:0);

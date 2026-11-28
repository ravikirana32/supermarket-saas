#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const exists=(p)=>fs.existsSync(path.join(root,p));
const hash=(p)=>crypto.createHash("sha256").update(fs.readFileSync(path.join(root,p))).digest("hex");
const checks=[];
const add=(id,ready,detail,blocking=true)=>checks.push({id,status:ready?"READY":blocking?"BLOCKED":"INFO",detail,blocking});
const pkg=JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8"));
const nodeMajor=Number(process.versions.node.split(".")[0]);
add("node-version",nodeMajor>=22,`Node ${process.versions.node}; expected Node 22 or newer`);
add("package-manager-pin",pkg.packageManager==="pnpm@10.0.0",`packageManager=${pkg.packageManager??"missing"}`);
const corepackCheck=spawnSync(process.platform==="win32"?"corepack.cmd":"corepack",["--version"],{encoding:"utf8"});
add("corepack",!corepackCheck.error&&corepackCheck.status===0,corepackCheck.error?`Corepack unavailable: ${corepackCheck.error.message}`:`Corepack exit=${corepackCheck.status}; version=${(corepackCheck.stdout??"").trim()}`);
add("lockfile",exists("pnpm-lock.yaml"),"Actual pnpm-lock.yaml required");
add("p180-lockfile-approval",exists("artifacts/p180-lockfile-approval-evidence.json"),"Completed P180 owner approval evidence required");
add("p182-dependency-approval",exists("artifacts/p182-dependency-review-approval.json"),"Completed P182 dependency decisions required");
add("p181-install-evidence",exists("artifacts/p181-frozen-install-evidence.json"),"Successful frozen-install evidence required before builds");
const workspaces=["backend/api","apps/superadmin","apps/storefront","apps/pos-desktop","apps/customer-mobile"];
const missingDeps=workspaces.filter(x=>!exists(`${x}/node_modules`));
add("workspace-dependencies",missingDeps.length===0,missingDeps.length?`node_modules missing for: ${missingDeps.join(", ")}`:"All workspace node_modules directories present");
const lockHash=exists("pnpm-lock.yaml")?hash("pnpm-lock.yaml"):null;
let p180={status:"NOT_RUN"},p182={status:"NOT_RUN"};
if(exists("scripts/p180-lockfile-approval-evidence.mjs")) {
 const r=spawnSync(process.execPath,[path.join(root,"scripts/p180-lockfile-approval-evidence.mjs")],{cwd:root,encoding:"utf8"});
 try{p180=JSON.parse(r.stdout)}catch{p180={status:"ERROR",exitCode:r.status}}
}
if(exists("scripts/p182-validate-dependency-review.mjs")) {
 const r=spawnSync(process.execPath,[path.join(root,"scripts/p182-validate-dependency-review.mjs")],{cwd:root,encoding:"utf8"});
 try{p182=JSON.parse(r.stdout)}catch{p182={status:"ERROR",exitCode:r.status}}
}
add("p180-approval-validation",p180.status==="PASS",`P180 status: ${p180.status}`);
add("p182-dependency-validation",p182.status==="PASS",`P182 status: ${p182.status}`);
const installEvidencePath="artifacts/p181-frozen-install-evidence.json";
let installEvidence=null;
if(exists(installEvidencePath)) {
 try{installEvidence=JSON.parse(fs.readFileSync(path.join(root,installEvidencePath),"utf8"))}catch{}
}
add("frozen-install-result",!!installEvidence&&installEvidence.outcome==="PASS"&&installEvidence.exitCode===0&&installEvidence.lockfileSha256===lockHash,
 "Frozen install must pass and match the current lockfile");
const blockers=checks.filter(x=>x.blocking&&x.status==="BLOCKED");
const report={
 phase:"P183",
 generatedAt:new Date().toISOString(),
 environment:{platform:process.platform,arch:process.arch,node:process.versions.node,cpus:os.cpus().length},
 lockfileSha256:lockHash,
 status:blockers.length?"BLOCKED":"READY_FOR_BUILD_GATE",
 readyCheckCount:checks.filter(x=>x.status==="READY").length,
 blockerCount:blockers.length,
 checks,
 nextAction:blockers.length?"Resolve every blocking prerequisite; do not bypass gates.":"Run P181 workspace build gate with explicit opt-in."
};
fs.mkdirSync(path.join(root,"artifacts"),{recursive:true});
fs.writeFileSync(path.join(root,"artifacts/p183-installation-readiness.json"),JSON.stringify(report,null,2)+"\n");
console.log(JSON.stringify(report,null,2));
process.exit(blockers.length?2:0);

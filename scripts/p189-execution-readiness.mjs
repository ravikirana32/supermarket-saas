#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const exists=p=>fs.existsSync(path.join(root,p));
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const hash=p=>crypto.createHash("sha256").update(fs.readFileSync(path.join(root,p))).digest("hex");
const checks=[];
const add=(id,ready,detail)=>checks.push({id,status:ready?"READY":"BLOCKED",detail});
const pkg=read("package.json");
add("node-runtime",Number(process.versions.node.split(".")[0])>=22,`Node ${process.versions.node}; requires >=22`);
add("package-manager-pin",pkg.packageManager==="pnpm@10.0.0",`packageManager=${pkg.packageManager??"missing"}`);
const cp=spawnSync(process.platform==="win32"?"corepack.cmd":"corepack",["--version"],{cwd:root,encoding:"utf8",timeout:10000});
add("corepack",!cp.error&&cp.status===0,cp.error?cp.error.message:`Corepack ${(cp.stdout??"").trim()}`);
const p182=spawnSync(process.execPath,[path.join(root,"scripts/p182-validate-dependency-review.mjs")],{cwd:root,encoding:"utf8"});
let p182Result={status:"ERROR"};try{p182Result=JSON.parse(p182.stdout)}catch{}
add("p182-owner-dependency-approval",p182.status===0&&p182Result.status==="PASS",`P182 validator: ${p182Result.status}; actual owner decision evidence required`);
const lockPresent=exists("pnpm-lock.yaml");
const lockHash=lockPresent?hash("pnpm-lock.yaml"):null;
add("real-lockfile",lockPresent,"A real pnpm-lock.yaml is required; P189 does not generate one");
const p180=spawnSync(process.execPath,[path.join(root,"scripts/p180-lockfile-approval-evidence.mjs")],{cwd:root,encoding:"utf8"});
let p180Result={status:"ERROR"};try{p180Result=JSON.parse(p180.stdout)}catch{}
add("p180-lockfile-owner-approval",p180.status===0&&p180Result.status==="PASS",`P180 validator: ${p180Result.status}; approval must bind exact lockfile SHA-256`);
const p180Path="artifacts/p180-lockfile-approval-evidence.json";
const p182Path="artifacts/p182-dependency-review-approval.json";
add("approval-files-present",exists(p180Path)&&exists(p182Path),"Both actual approval records must exist");
let install=null;const installPath="artifacts/p181-frozen-install-evidence.json";
try{if(exists(installPath))install=read(installPath)}catch{}
const installValid=!!install&&install.outcome==="PASS"&&install.exitCode===0&&install.lockfileSha256===lockHash&&exists(p180Path)&&install.approvalEvidenceSha256===hash(p180Path)&&install.lifecycleScripts==="DISABLED";
add("frozen-install-evidence",installValid,"For build readiness, P181 install evidence must pass and bind current lockfile and P180 approval hash");
const targets=[
 {name:"@supermarket/api",path:"backend/api",commands:["typecheck","build"]},
 {name:"@supermarket/superadmin",path:"apps/superadmin",commands:["typecheck","build"]},
 {name:"@supermarket/storefront",path:"apps/storefront",commands:["build"]},
 {name:"@supermarket/pos-desktop",path:"apps/pos-desktop",commands:["build"]},
 {name:"@supermarket/customer-mobile",path:"apps/customer-mobile",commands:["typecheck"]}
];
const workspaces=targets.map(t=>{
 let m=null;try{m=read(`${t.path}/package.json`)}catch{}
 const missing=t.commands.filter(c=>typeof m?.scripts?.[c]!=="string"||!m.scripts[c].trim());
 const installed=exists(`${t.path}/node_modules`);
 return {package:t.name,path:t.path,manifestValid:m?.name===t.name,missingCommands:missing,dependenciesInstalled:installed,commands:t.commands.map(c=>`corepack pnpm@10.0.0 --filter ${t.name} run ${c}`)};
});
for(const t of workspaces)add(`workspace:${t.package}`,t.manifestValid&&!t.missingCommands.length&&t.dependenciesInstalled,`manifest=${t.manifestValid}; missing commands=${t.missingCommands.join(",")||"none"}; node_modules=${t.dependenciesInstalled}`);
const blockers=checks.filter(x=>x.status==="BLOCKED");
const p182Hash=exists(p182Path)?hash(p182Path):null;
const p180Hash=exists(p180Path)?hash(p180Path):null;
const result={
 phase:"P189",generatedAt:new Date().toISOString(),status:blockers.length?"BLOCKED":"READY_FOR_BUILD_GATE",
 approvalChain:{p182Status:p182Result.status,p182EvidenceSha256:p182Hash,p180Status:p180Result.status,p180EvidenceSha256:p180Hash,lockfileSha256:lockHash,installEvidencePresent:!!install,installEvidenceValid:installValid},
 environment:{node:process.versions.node,platform:process.platform,arch:process.arch,corepack:(cp.stdout??"").trim()},
 checks,workspaces,blockerCount:blockers.length,
 execution:{registryResolution:false,lockfileGeneration:false,installation:false,builds:false},
 nextAction:blockers.length?"Resolve all listed blockers through human approval and authorized execution; rerun P189.":"P181 frozen-install gate and then P181 build gate may be run with explicit owner opt-in.",
 safety:"Readiness audit only. Never sets approval, resolves dependencies, contacts a registry, generates a lockfile, installs packages or builds workspaces."
};
fs.writeFileSync(path.join(root,"artifacts/p189-execution-readiness.json"),JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result,null,2));
process.exit(blockers.length?2:0);

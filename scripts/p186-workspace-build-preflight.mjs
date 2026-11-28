#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const exists=p=>fs.existsSync(path.join(root,p));
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const hash=p=>crypto.createHash("sha256").update(fs.readFileSync(path.join(root,p))).digest("hex");
const checks=[];
const add=(id,ok,detail)=>checks.push({id,status:ok?"PASS":"BLOCKED",detail});
const pkg=read("package.json");
add("node-major",Number(process.versions.node.split(".")[0])>=22,`Node ${process.versions.node}; expected >=22`);
add("package-manager-pin",pkg.packageManager==="pnpm@10.0.0",`packageManager=${pkg.packageManager??"missing"}`);
const cp=spawnSync(process.platform==="win32"?"corepack.cmd":"corepack",["--version"],{encoding:"utf8"});
add("corepack-available",!cp.error&&cp.status===0,cp.error?cp.error.message:`Corepack ${(cp.stdout??"").trim()}`);
const inventory=read("artifacts/p182-dependency-review-inventory.json");
const p182=spawnSync(process.execPath,[path.join(root,"scripts/p182-validate-dependency-review.mjs")],{cwd:root,encoding:"utf8"});
let p182Status="ERROR";try{p182Status=JSON.parse(p182.stdout).status}catch{}
add("dependency-approval",p182Status==="PASS",`P182 validator=${p182Status}`);
const lock=exists("pnpm-lock.yaml");
add("lockfile-present",lock,"A real pnpm-lock.yaml is required");
let p180Status="ERROR";
const p180=spawnSync(process.execPath,[path.join(root,"scripts/p180-lockfile-approval-evidence.mjs")],{cwd:root,encoding:"utf8"});
try{p180Status=JSON.parse(p180.stdout).status}catch{}
add("lockfile-approval",lock&&p180Status==="PASS",`P180 validator=${p180Status}`);
const installPath="artifacts/p181-frozen-install-evidence.json";
let install=null;try{if(exists(installPath))install=read(installPath)}catch{}
const lockHash=lock?hash("pnpm-lock.yaml"):null;
const approvalPath="artifacts/p180-lockfile-approval-evidence.json";
const installValid=!!install&&install.outcome==="PASS"&&install.exitCode===0&&install.lockfileSha256===lockHash&&exists(approvalPath)&&install.approvalEvidenceSha256===hash(approvalPath);
add("frozen-install-evidence",installValid,"Must be successful and bound to current lockfile and P180 approval hash");
const targets=[
 {name:"@supermarket/api",path:"backend/api",commands:["typecheck","build"]},
 {name:"@supermarket/superadmin",path:"apps/superadmin",commands:["typecheck","build"]},
 {name:"@supermarket/storefront",path:"apps/storefront",commands:["build"]},
 {name:"@supermarket/pos-desktop",path:"apps/pos-desktop",commands:["build"]},
 {name:"@supermarket/customer-mobile",path:"apps/customer-mobile",commands:["typecheck"]}
];
const workspaces=[];
for(const target of targets){
 const manifestPath=`${target.path}/package.json`;
 let manifest=null;try{manifest=read(manifestPath)}catch{}
 const packageMatches=manifest?.name===target.name;
 const missingCommands=target.commands.filter(c=>typeof manifest?.scripts?.[c]!=="string"||!manifest.scripts[c].trim());
 const nodeModules=exists(`${target.path}/node_modules`);
 workspaces.push({package:target.name,path:target.path,packageManifestPresent:!!manifest,packageNameMatches:packageMatches,requiredCommands:target.commands,missingCommands,dependenciesInstalled:nodeModules,plan:target.commands.map(command=>`corepack pnpm@10.0.0 --filter ${target.name} run ${command}`)});
 add(`workspace:${target.name}`,packageMatches&&missingCommands.length===0&&nodeModules,`manifest=${packageMatches?"OK":"MISSING_OR_NAME_MISMATCH"}; missing commands=${missingCommands.join(",")||"none"}; node_modules=${nodeModules}`);
}
const blockers=checks.filter(x=>x.status==="BLOCKED");
const result={
 phase:"P186",generatedAt:new Date().toISOString(),
 status:blockers.length?"BLOCKED":"READY_FOR_P181_BUILD_GATE",
 environment:{platform:process.platform,arch:process.arch,node:process.versions.node,cpus:os.cpus().length,corepack:(cp.stdout??"").trim()},
 dependencyInventory:{drifts:inventory.sharedDependencySpecDrifts.length,inventorySha256:inventory.inventorySha256},
 lockfileSha256:lockHash,
 checks,workspaces,blockerCount:blockers.length,
 commandsExecuted:{registry:false,lockfileGeneration:false,install:false,build:false},
 nextAction:blockers.length?"Resolve approval, lockfile, frozen-install and workspace dependency blockers; rerun this preflight.":"Run P181 build gate with explicit owner opt-in.",
 safety:"Preflight only. It does not approve, resolve dependencies, install packages or execute builds."
};
fs.mkdirSync(path.join(root,"artifacts"),{recursive:true});
fs.writeFileSync(path.join(root,"artifacts/p186-workspace-build-preflight.json"),JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result,null,2));
process.exit(blockers.length?2:0);

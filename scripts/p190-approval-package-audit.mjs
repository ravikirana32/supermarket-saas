#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const hash=p=>crypto.createHash("sha256").update(fs.readFileSync(path.join(root,p))).digest("hex");
const manifestPaths=["package.json","backend/api/package.json","apps/superadmin/package.json","apps/storefront/package.json","apps/pos-desktop/package.json","apps/customer-mobile/package.json"];
const manifestDigest=crypto.createHash("sha256").update(manifestPaths.map(p=>`${p}  ${hash(p)}`).join("\n")+"\n").digest("hex");
const inventory=read("artifacts/p182-dependency-review-inventory.json");
const template=read("artifacts/p190-lockfile-generation-authorization-template.json");
const errors=[];
if(template.status!=="PENDING_OWNER_AUTHORIZATION")errors.push("Authorization template must remain pending");
if(template.dependencyInventorySha256!==inventory.inventorySha256)errors.push("Template semantic inventory digest is stale");
if(template.dependencyInventoryFileSha256!==hash("artifacts/p182-dependency-review-inventory.json"))errors.push("Template inventory file digest is stale");
if(template.packageManifestsSha256!==manifestDigest)errors.push("Template package manifest digest is stale");
if(template.networkAccessApproved!==false||template.lockfileOverwriteApproved!==false||template.rollbackPlanConfirmed!==false)errors.push("Template authorization booleans must remain false");
const p182=spawnSync(process.execPath,[path.join(root,"scripts/p182-validate-dependency-review.mjs")],{cwd:root,encoding:"utf8"});
let p182Status="ERROR";try{p182Status=JSON.parse(p182.stdout).status}catch{}
const p180=spawnSync(process.execPath,[path.join(root,"scripts/p180-lockfile-approval-evidence.mjs")],{cwd:root,encoding:"utf8"});
let p180Status="ERROR";try{p180Status=JSON.parse(p180.stdout).status}catch{}
const auth=spawnSync(process.execPath,[path.join(root,"scripts/p190-validate-generation-authorization.mjs")],{cwd:root,encoding:"utf8"});
let authStatus="ERROR";try{authStatus=JSON.parse(auth.stdout).status}catch{}
const lockPresent=fs.existsSync(path.join(root,"pnpm-lock.yaml"));
const result={
 phase:"P190",generatedAt:new Date().toISOString(),
 status:errors.length?"INVALID_TEMPLATE":(p182Status==="PASS"&&p180Status==="PASS"&&authStatus==="PASS"?"AUTHORIZED":"OWNER_ACTION_REQUIRED"),
 inventory:{semanticSha256:inventory.inventorySha256,fileSha256:hash("artifacts/p182-dependency-review-inventory.json"),packageManifestsSha256:manifestDigest,driftGroups:inventory.sharedDependencySpecDrifts.length},
 approval:{p182Status,p180Status,generationAuthorizationStatus:authStatus,templateStatus:template.status},
 lockfile:{present:lockPresent,sha256:lockPresent?hash("pnpm-lock.yaml"):null},
 checks:{templateIntegrity:errors.length===0,registryResolutionPerformed:false,lockfileGenerationPerformed:false,installationPerformed:false,buildsPerformed:false},
 errors,nextAction:errors.length?"Repair stale P190 template before review.":authStatus!=="PASS"?"Owner must complete P182 decisions, explicitly authorize registry/lockfile generation and approve rollback scope.":p180Status!=="PASS"?"Review generated lockfile hash and complete P180 owner approval.":"Run P189/P186 readiness and only then explicitly opt into P181 installation/build gates.",
 safety:"Audit only; no registry, lockfile write, installation or build."
};
fs.writeFileSync(path.join(root,"artifacts/p190-approval-package-audit.json"),JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result,null,2));
process.exit(errors.length?1:2);

#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const file="artifacts/p190-lockfile-generation-authorization.json";
const invFile="artifacts/p182-dependency-review-inventory.json";
const p182File="artifacts/p182-dependency-review-approval.json";
const errors=[];
const manifestPaths=["package.json","backend/api/package.json","apps/superadmin/package.json","apps/storefront/package.json","apps/pos-desktop/package.json","apps/customer-mobile/package.json"];
const manifestDigest=()=>crypto.createHash("sha256").update(manifestPaths.map(p=>`${p}  ${hash(p)}`).join("\n")+"\n").digest("hex");
const exists=p=>fs.existsSync(path.join(root,p));
const hash=p=>crypto.createHash("sha256").update(fs.readFileSync(path.join(root,p))).digest("hex");
const fail=m=>errors.push(m);
let a=null,inv=null;
try{a=JSON.parse(fs.readFileSync(path.join(root,file),"utf8"))}catch{fail("P190 owner generation authorization is missing or invalid JSON")}
try{inv=JSON.parse(fs.readFileSync(path.join(root,invFile),"utf8"))}catch{fail("P182 dependency inventory is missing or invalid")}
if(a){
 for(const k of ["authorizedBy","authorizedAt","changeReference","registryOrigin","authorizationScope","approvedDependencyDecisionsSha256"])if(typeof a[k]!=="string"||!a[k].trim())fail(`${k} is required`);
 if(a.schemaVersion!==1||a.phase!=="P190")fail("Unsupported P190 authorization schema or phase");
 if(a.status!=="APPROVED")fail("status must be APPROVED");
 if(a.operation!=="generate-lockfile")fail("operation must be generate-lockfile");
 if(a.packageManager!=="pnpm@10.0.0")fail("packageManager must be pinned to pnpm@10.0.0");
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(a.authorizedAt||"")||Number.isNaN(Date.parse(a.authorizedAt)))fail("authorizedAt must be valid timezone-qualified ISO-8601");
 if(a.networkAccessApproved!==true)fail("networkAccessApproved must be explicitly true");
 if(a.lockfileOverwriteApproved!==true)fail("lockfileOverwriteApproved must be explicitly true, even when generation is intended only for an absent lockfile");
 if(a.rollbackPlanConfirmed!==true)fail("rollbackPlanConfirmed must be explicitly true");
 try{const u=new URL(a.registryOrigin);if(u.protocol!=="https:"||u.username||u.password||u.pathname!=="/"&&u.pathname!==""||u.search||u.hash)fail("registryOrigin must be a credential-free HTTPS origin only")}catch{fail("registryOrigin must be a valid HTTPS origin")}
 if(!/^[a-f0-9]{64}$/.test(a.approvedDependencyDecisionsSha256||""))fail("approvedDependencyDecisionsSha256 must be a lowercase SHA-256 digest");
}
if(inv&&a){
 if(a.dependencyInventorySha256!==inv.inventorySha256)fail("Authorization semantic inventory digest is stale");
 if(a.dependencyInventoryFileSha256!==hash(invFile))fail("Authorization inventory file hash is stale");
 if(a.packageManifestsSha256!==manifestDigest())fail("Authorization package manifest digest is stale");
 if(!exists(p182File))fail("P182 owner dependency approval evidence is missing");
 else {
  if(a.approvedDependencyDecisionsSha256!==hash(p182File))fail("Authorization must bind the exact P182 owner approval file");
  const p182=JSON.parse(fs.readFileSync(path.join(root,p182File),"utf8"));
  if(p182.reviewStatus!=="approved")fail("P182 dependency decisions are not approved");
  const validation=spawnSync(process.execPath,[path.join(root,"scripts/p182-validate-dependency-review.mjs")],{cwd:root,encoding:"utf8"});
  if(validation.status!==0)fail("P182 dependency decision validator must pass before lockfile generation");
 }
}
const result={phase:"P190",check:"lockfile-generation-authorization",status:errors.length?"BLOCKED":"PASS",authorizationPresent:exists(file),lockfileAlreadyPresent:exists("pnpm-lock.yaml"),errors,validatedAt:new Date().toISOString(),safety:"Validation only; no registry request and no lockfile write."};
console.log(JSON.stringify(result,null,2));
process.exit(errors.length?2:0);

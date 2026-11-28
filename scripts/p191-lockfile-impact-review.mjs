#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
import {sha256,canonicalManifestDigest,reviewLockfileState} from "./p191-lockfile-impact-lib.mjs";
function readJson(p){return JSON.parse(fs.readFileSync(path.join(root,p),"utf8"))}
const manifestPaths=["package.json","backend/api/package.json","apps/superadmin/package.json","apps/storefront/package.json","apps/pos-desktop/package.json","apps/customer-mobile/package.json"];
const inventoryPath="artifacts/p182-dependency-review-inventory.json";
const lockPath="pnpm-lock.yaml";
const lockPresent=fs.existsSync(path.join(root,lockPath));
const inventory=readJson(inventoryPath);
const manifestDigest=canonicalManifestDigest(root,manifestPaths);
const lockHash=lockPresent?sha256(fs.readFileSync(path.join(root,lockPath))):null;
const receiptPath="artifacts/p190-lockfile-generation-record.json";
const authPath="artifacts/p190-lockfile-generation-authorization.json";
const p182Path="artifacts/p182-dependency-review-approval.json";
const p180Path="artifacts/p180-lockfile-approval-evidence.json";
const optional=p=>fs.existsSync(path.join(root,p))?readJson(p):null;
const receipt=optional(receiptPath), auth=optional(authPath), p182=optional(p182Path), p180=optional(p180Path);
const authorization=auth?{...auth,fileSha256:sha256(fs.readFileSync(path.join(root,authPath)))}:null;
const impact=inventory.sharedDependencySpecDrifts.map(d=>({
  dependency:d.name,
  workspaceCount:new Set(d.declarations.map(x=>x.package)).size,
  declarations:d.declarations.map(x=>({workspace:x.package,section:x.section,currentSpec:x.spec})),
  distinctSpecs:d.distinctSpecs,
  impact:"A lockfile resolution can affect every workspace declaring this dependency; no version is selected by this audit."
}));
const review=reviewLockfileState({
  lockfilePresent:lockPresent,receipt,authorization,lockfileSha256:lockHash,
  manifestDigest,inventoryFileSha256:sha256(fs.readFileSync(path.join(root,inventoryPath))),
  p182ApprovalSha256:p182?sha256(fs.readFileSync(path.join(root,p182Path))):null,p180Approval:p180
});
const result={
  phase:"P191",generatedAt:new Date().toISOString(),status:review.status,
  dependencyImpact:{manifestCount:manifestPaths.length,sharedDriftGroupCount:impact.length,groups:impact},
  evidence:{lockfilePresent:lockPresent,lockfileSha256:lockHash,manifestDigest,inventorySemanticSha256:inventory.inventorySha256,
    inventoryFileSha256:sha256(fs.readFileSync(path.join(root,inventoryPath))),
    receiptPresent:!!receipt,authorizationPresent:!!auth,p182ApprovalPresent:!!p182,p180ApprovalPresent:!!p180},
  review,rollback:{
    requiredBeforeReplacement:["Create immutable backup of current pnpm-lock.yaml (if present) and record SHA-256","Record owner, change ticket, UTC timestamp and approved registry origin","Never overwrite in place; generate to isolated temporary path or retain byte-identical backup","Compare manifest and lockfile diffs; run P180 security/lifecycle/license review","Restore backup and verify SHA-256 if review or frozen install fails"],
    overwriteAllowed:false,automaticRollbackPerformed:false
  },
  operations:{registryAccess:false,lockfileGeneration:false,installation:false,builds:false},
  nextAction:review.issues.length?"Complete owner-approved P182/P190/P180 evidence and regenerate this read-only review; no execution is authorized.":"Proceed only to separately approved P181 frozen-install gate.",
  issues:review.issues
};
fs.mkdirSync(path.join(root,"artifacts"),{recursive:true});
fs.writeFileSync(path.join(root,"artifacts/p191-lockfile-impact-review.json"),JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result,null,2));
if(review.issues.length) process.exit(2);

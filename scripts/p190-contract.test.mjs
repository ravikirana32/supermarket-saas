#!/usr/bin/env node
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const hash=p=>crypto.createHash("sha256").update(fs.readFileSync(path.join(root,p))).digest("hex");
test("P190 authorization template is pending and denies all privileged actions",()=>{
 const t=read("artifacts/p190-lockfile-generation-authorization-template.json");
 assert.equal(t.status,"PENDING_OWNER_AUTHORIZATION");
 assert.equal(t.networkAccessApproved,false);assert.equal(t.lockfileOverwriteApproved,false);assert.equal(t.rollbackPlanConfirmed,false);
});
test("authorization template binds current dependency inventory semantic and file hashes",()=>{
 const t=read("artifacts/p190-lockfile-generation-authorization-template.json");
 assert.equal(t.dependencyInventorySha256,read("artifacts/p182-dependency-review-inventory.json").inventorySha256);
 assert.equal(t.dependencyInventoryFileSha256,hash("artifacts/p182-dependency-review-inventory.json"));
});
test("authorization template binds all six package manifests",()=>{
 const paths=["package.json","backend/api/package.json","apps/superadmin/package.json","apps/storefront/package.json","apps/pos-desktop/package.json","apps/customer-mobile/package.json"];
 const digest=crypto.createHash("sha256").update(paths.map(p=>`${p}  ${hash(p)}`).join("\n")+"\n").digest("hex");
 assert.equal(read("artifacts/p190-lockfile-generation-authorization-template.json").packageManifestsSha256,digest);
});
test("authorization validator blocks when owner authorization is absent",()=>{
 const r=spawnSync(process.execPath,["scripts/p190-validate-generation-authorization.mjs"],{cwd:root,encoding:"utf8"});
 assert.equal(r.status,2);assert.equal(JSON.parse(r.stdout).status,"BLOCKED");
});
test("lockfile generation gate is opt-in and blocked by default",()=>{
 const r=spawnSync(process.execPath,["scripts/p190-lockfile-generation-gate.mjs"],{cwd:root,encoding:"utf8",env:{...process.env,P190_LOCKFILE_GENERATION:""}});
 assert.equal(r.status,2);assert.match(r.stdout,/BLOCKED/);
});
test("P190 audit never performs privileged operations",()=>{
 const r=spawnSync(process.execPath,["scripts/p190-approval-package-audit.mjs"],{cwd:root,encoding:"utf8"});
 assert.equal(r.status,2);
 const a=JSON.parse(r.stdout);
 assert.equal(a.checks.registryResolutionPerformed,false);assert.equal(a.checks.lockfileGenerationPerformed,false);
 assert.equal(a.checks.installationPerformed,false);assert.equal(a.checks.buildsPerformed,false);
});
test("P190 generation gate refuses overwrite of an existing lockfile in source",()=>{
 const s=fs.readFileSync(path.join(root,"scripts/p190-lockfile-generation-gate.mjs"),"utf8");
 assert.match(s,/Refusing overwrite/);
});
test("P190 generation records are explicitly pending P180 review",()=>{
 const s=fs.readFileSync(path.join(root,"scripts/p190-lockfile-generation-gate.mjs"),"utf8");
 assert.match(s,/GENERATED_PENDING_REVIEW/);assert.match(s,/It is NOT approved/);
});

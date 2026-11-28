import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import { buildEvidenceMatrix, validateMatrix, ownerHandoffChecklist } from "./p200-release-evidence-matrix-lib.mjs";
function fixture(){
 const d=fs.mkdtempSync(path.join(os.tmpdir(),"p200-"));
 for(const p of ["package.json","backend/api/package.json","apps/superadmin/package.json","apps/storefront/package.json","apps/pos-desktop/package.json","apps/customer-mobile/package.json"]){
  const f=path.join(d,p);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,JSON.stringify({name:p,version:"1.0.0"}));
 }
 return d;
}
test("six workspace manifests are enumerated and hashed",()=>{const d=fixture();const m=buildEvidenceMatrix(d);assert.equal(m.workspaces.length,6);assert.equal(m.summary.validWorkspaceCount,6);assert.ok(m.workspaces.every(x=>x.digest?.length===64));fs.rmSync(d,{recursive:true,force:true});});
test("missing evidence blocks release without inflating readiness",()=>{const d=fixture();const m=buildEvidenceMatrix(d);assert.equal(m.summary.readiness,"BLOCKED");assert.equal(m.summary.score,30);assert.ok(m.blockers.length>=7);assert.equal(validateMatrix(m).valid,true);fs.rmSync(d,{recursive:true,force:true});});
test("invalid manifest is a blocker",()=>{const d=fixture();fs.writeFileSync(path.join(d,"apps/storefront/package.json"),"{");const m=buildEvidenceMatrix(d);assert.ok(m.blockers.some(x=>x.code==="PACKAGE_MANIFEST_INVALID"));fs.rmSync(d,{recursive:true,force:true});});
test("ready cannot coexist with blockers",()=>{const m={schemaVersion:1,workspaces:Array(6).fill({}),summary:{readiness:"READY",score:100,blockerCount:1},blockers:[{code:"X"}]};assert.deepEqual(validateMatrix(m).errors,["READY_WITH_BLOCKERS"]);});
test("handoff requires explicit owner decisions and signoff",()=>{const d=fixture();const h=ownerHandoffChecklist(buildEvidenceMatrix(d));assert.ok(h.filter(x=>x.id!=="release-gate").every(x=>x.status==="PENDING"));assert.equal(h.at(-1).status,"BLOCKED");fs.rmSync(d,{recursive:true,force:true});});

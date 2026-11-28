#!/usr/bin/env node
import assert from "node:assert/strict";
import {auditWorkspaceCoverage,auditSnapshotParity,buildP195Review} from "./p195-workspace-review-lib.mjs";
let n=0;const test=(name,fn)=>{fn();n++;console.log("PASS",name)};
const manifests=[
 {path:"package.json",importer:".",name:"root",data:{dependencies:{alpha:"^1.0.0"}}},
 {path:"apps/a/package.json",importer:"apps/a",name:"a",data:{devDependencies:{beta:"~2.0.0"}}}
];
const lock={lockfileVersion:"9.0",importers:{
 ".":{dependencies:{alpha:{specifier:"^1.0.0",version:"1.0.0"}},devDependencies:{},optionalDependencies:{}},
 "apps/a":{dependencies:{},devDependencies:{beta:{specifier:"~2.0.0",version:"2.0.1"}},optionalDependencies:{}}
},packages:{"alpha@1.0.0":{},"beta@2.0.1":{}},snapshots:{"alpha@1.0.0":{},"beta@2.0.1":{}}};
test("all expected workspace importers are covered",()=>assert.equal(auditWorkspaceCoverage({manifests,parsed:lock}).status,"WORKSPACE_COVERAGE_PASS"));
test("missing workspace importer blocks",()=>assert.ok(auditWorkspaceCoverage({manifests,parsed:{...lock,importers:{".":lock.importers["."]}}}).findings.some(x=>x.code==="LOCKFILE_IMPORTER_MISSING")));
test("unexpected importer is reviewed",()=>assert.ok(auditWorkspaceCoverage({manifests,parsed:{...lock,importers:{...lock.importers,tools:{}}}}).findings.some(x=>x.code==="UNEXPECTED_LOCKFILE_IMPORTER")));
test("manifest dependency absent from lock blocks",()=>assert.ok(auditWorkspaceCoverage({manifests,parsed:{...lock,importers:{".":{dependencies:{},devDependencies:{},optionalDependencies:{}}, "apps/a":lock.importers["apps/a"]}}}).findings.some(x=>x.code==="MANIFEST_DEPENDENCY_MISSING_FROM_LOCK")));
test("specifier drift blocks",()=>assert.ok(auditWorkspaceCoverage({manifests,parsed:{...lock,importers:{".":{...lock.importers["."],dependencies:{alpha:{specifier:"^2.0.0",version:"1.0.0"}}},"apps/a":lock.importers["apps/a"]}}}).findings.some(x=>x.code==="IMPORTER_SPECIFIER_MISMATCH")));
test("unresolved importer version blocks",()=>assert.ok(auditWorkspaceCoverage({manifests,parsed:{...lock,importers:{".":{dependencies:{alpha:{specifier:"^1.0.0"}},devDependencies:{},optionalDependencies:{}}, "apps/a":lock.importers["apps/a"]}}}).findings.some(x=>x.code==="IMPORTER_RESOLUTION_MISSING")));
test("stale lock importer dependency requests review",()=>assert.ok(auditWorkspaceCoverage({manifests,parsed:{...lock,importers:{".":{...lock.importers["."],dependencies:{...lock.importers["."].dependencies,stale:{specifier:"*",version:"1.0.0"}}},"apps/a":lock.importers["apps/a"]}}}).findings.some(x=>x.code==="LOCK_IMPORTER_DEPENDENCY_NOT_IN_MANIFEST")));
test("snapshot must have package metadata",()=>assert.ok(auditSnapshotParity({...lock,snapshots:{...lock.snapshots,"orphan@9.0.0":{}}}).findings.some(x=>x.code==="SNAPSHOT_METADATA_MISSING")));
test("metadata without snapshot is reviewed",()=>assert.ok(auditSnapshotParity({...lock,packages:{...lock.packages,"unused@4.0.0":{}}}).findings.some(x=>x.code==="PACKAGE_METADATA_WITHOUT_SNAPSHOT")));
test("duplicate peer-context snapshots are surfaced not conflated",()=>assert.ok(auditSnapshotParity({...lock,snapshots:{...lock.snapshots,"beta@2.0.1(peer@1)":{},"beta@2.0.1(peer@2)":{}}}).findings.some(x=>x.code==="MULTIPLE_SNAPSHOT_PEER_CONTEXTS")));
test("duplicate package identities are surfaced",()=>assert.ok(auditSnapshotParity({...lock,packages:{...lock.packages,"beta@2.0.1(peer@1)":{},"beta@2.0.1(peer@2)":{}}}).findings.some(x=>x.code==="DUPLICATE_PACKAGE_METADATA_IDENTITY")));
test("missing workspace manifest blocks",()=>assert.ok(auditWorkspaceCoverage({manifests,missingManifests:["apps/missing/package.json"],parsed:lock}).findings.some(x=>x.code==="WORKSPACE_MANIFEST_MISSING")));
test("P195 review binds exact lockfile hash",()=>assert.match(buildP195Review({lockfileText:"lockfileVersion: '9.0'\nimporters:\n  .:\npackages:\nsnapshots:\n",manifests:[]}).lockfileSha256,/^[a-f0-9]{64}$/));
test("no package metadata and no snapshots is still reported as review status",()=>assert.equal(auditSnapshotParity({packages:{},snapshots:{}}).status,"SNAPSHOT_PARITY_PASS"));
console.log(`P195 contract tests: ${n}/14 PASS`);

#!/usr/bin/env node
import assert from "node:assert/strict";
import {analyzeDependencyGraph,validateSecurityEvidence} from "./p194-dependency-graph-lib.mjs";
let n=0;const test=(name,fn)=>{fn();n++;console.log("PASS",name)};
const fixture=`lockfileVersion: '9.0'
importers:
  .:
    dependencies:
      alpha:
        specifier: ^1.0.0
        version: 1.0.0
  apps/shop:
    dependencies:
      gamma:
        specifier: ^3.0.0
        version: 3.0.0
packages:
  alpha@1.0.0:
    resolution:
      integrity: sha512-a
  beta@2.0.0:
    resolution:
      integrity: sha512-b
  gamma@3.0.0:
    resolution:
      integrity: sha512-c
  orphan@9.0.0:
    resolution:
      integrity: sha512-o
snapshots:
  alpha@1.0.0:
    dependencies:
      beta: 2.0.0
  beta@2.0.0:
  gamma@3.0.0:
  orphan@9.0.0:
`;
const graph=analyzeDependencyGraph(fixture);
test("recognizes lockfile v9",()=>assert.equal(graph.lockfileVersion,"9.0"));
test("counts both workspace importers",()=>assert.equal(graph.summary.importers,2));
test("resolves importer roots",()=>assert.equal(graph.summary.rootReferences,2));
test("traverses transitive dependency",()=>assert.ok(graph.reachable.includes("beta@2.0.0")));
test("detects orphan snapshot",()=>assert.deepEqual(graph.unreachable,["orphan@9.0.0"]));
test("does not mark reachable roots as orphan",()=>assert.ok(!graph.unreachable.includes("alpha@1.0.0")));
test("preserves unresolved importer blockers",()=>{const x=analyzeDependencyGraph(fixture.replace("version: 3.0.0","version: 8.8.8"));assert.ok(x.findings.some(f=>f.code==="IMPORTER_REFERENCE_UNRESOLVED"))});
test("detects unresolved transitive reference",()=>{const x=analyzeDependencyGraph(fixture.replace("beta: 2.0.0","beta: 8.0.0"));assert.ok(x.findings.some(f=>f.code==="TRANSITIVE_REFERENCE_UNRESOLVED"))});
test("detects missing package metadata",()=>{const x=analyzeDependencyGraph(fixture.replace("  beta@2.0.0:\n    resolution:\n      integrity: sha512-b\n",""));assert.ok(x.findings.some(f=>f.code==="SNAPSHOT_WITHOUT_PACKAGE_METADATA"))});
test("reports exact lockfile digest",()=>assert.match(graph.lockfileSha256,/^[a-f0-9]{64}$/));
const evidence={schemaVersion:"1.0",lockfileSha256:"a".repeat(64),evidenceFiles:[{path:"sbom.json",sha256:"x"}],advisoryFindings:[]};
test("validates evidence file hash",()=>assert.equal(validateSecurityEvidence({evidence,files:{ "sbom.json":"payload"}}).errors[0],"EVIDENCE_FILE_HASH_MISMATCH:sbom.json"));
test("accepts exact evidence hash",()=>{const crypto=awaitlessHash("payload");const e={...evidence,evidenceFiles:[{path:"sbom.json",sha256:crypto}]};assert.equal(validateSecurityEvidence({evidence:e,files:{"sbom.json":"payload"}}).status,"EVIDENCE_INTAKE_VALIDATION_PASS")});
test("requires confirmed advisory identity fields",()=>{const e={...evidence,evidenceFiles:[{path:"sbom.json",sha256:"x"}],advisoryFindings:[{id:"A",status:"CONFIRMED"}]};assert.ok(validateSecurityEvidence({evidence:e,files:{"sbom.json":"payload"}}).errors.some(x=>x.startsWith("CONFIRMED_ADVISORY_FIELDS_REQUIRED")))});
test("never labels intake as security clearance",()=>assert.equal(validateSecurityEvidence({evidence:{...evidence,evidenceFiles:[],advisoryFindings:[]},files:{}}).securityConclusion,"NOT_ASSESSED_BY_THIS_VALIDATOR"));
function awaitlessHash(s){return "239f59ed55e737c77147cf55ad0c1b030b6d7ee748a7426952f9b852d5a935e5"}
console.log(`P194 contract tests: ${n}/14 PASS`);

#!/usr/bin/env node
import assert from "node:assert/strict";
import {analyzeDependencyGraph,validateSecurityEvidence} from "./p194-dependency-graph-lib.mjs";
const lock=`lockfileVersion: '9.0'\nimporters:\n  .:\n    dependencies:\n      a:\n        specifier: ^1.0.0\n        version: 1.0.0\npackages:\n  a@1.0.0:\n    resolution:\n      integrity: sha512-a\nsnapshots:\n  a@1.0.0:\n`;
const g=analyzeDependencyGraph(lock);
assert.equal(g.summary.reachableNodes,1);
assert.equal(g.summary.unreachableNodes,0);
const bad=analyzeDependencyGraph(lock.replace("version: 1.0.0","version: 2.0.0"));
assert.equal(bad.status,"BLOCKED");
const ev={schemaVersion:"1.0",lockfileSha256:"a".repeat(64),evidenceFiles:[{path:"sbom.json",sha256:"239f59ed55e737c77147cf55ad0c1b030b6d7ee748a7426952f9b852d5a935e5"}],advisoryFindings:[]};
assert.equal(validateSecurityEvidence({evidence:ev,files:{"sbom.json":"payload"}}).status,"EVIDENCE_INTAKE_VALIDATION_PASS");
console.log("P194 verifier: 4/4 PASS");

#!/usr/bin/env node
import assert from "node:assert/strict";
import {auditWorkspaceCoverage,auditSnapshotParity} from "./p195-workspace-review-lib.mjs";
const manifests=[{path:"package.json",importer:".",name:"root",data:{dependencies:{a:"^1.0.0"}}}];
const parsed={lockfileVersion:"9.0",importers:{".":{dependencies:{a:{specifier:"^1.0.0",version:"1.0.0"}},devDependencies:{},optionalDependencies:{}}},packages:{"a@1.0.0":{}},snapshots:{"a@1.0.0":{}}};
assert.equal(auditWorkspaceCoverage({manifests,parsed}).status,"WORKSPACE_COVERAGE_PASS");
assert.equal(auditSnapshotParity(parsed).status,"SNAPSHOT_PARITY_PASS");
assert.equal(auditWorkspaceCoverage({manifests,parsed:{...parsed,importers:{}}}).status,"BLOCKED");
assert.equal(auditSnapshotParity({...parsed,snapshots:{"missing@2.0.0":{}}}).status,"BLOCKED");
console.log("P195 verifier: 4/4 PASS");

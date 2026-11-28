#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import {auditP199} from "./p199-install-artifact-attestation-lib.mjs";
const r=auditP199({root:".",now:"2026-11-27T00:00:00Z"});
assert.equal(r.phase,"P199");assert.equal(r.status,"BLOCKED");
assert.ok(r.blockers.includes("LOCK_MISSING"));
assert.deepEqual(r.execution,{registryAccess:false,lockfileWrite:false,installation:false,build:false});
for(const p of ["artifacts/p199-workspace-install-attestation.json","artifacts/p199-expected-package-inventory.json","artifacts/p199-observed-package-inventory.json","artifacts/p199-build-artifact-manifest.json","artifacts/p199-attestation.schema.json","docs/runbooks/gr7-p199-workspace-install-and-artifact-provenance.md"])assert.ok(fs.existsSync(p),p);
console.log("P199 verifier: 8/8 PASS");

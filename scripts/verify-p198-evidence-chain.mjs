#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import {auditEvidenceChain} from "./p198-evidence-chain-lib.mjs";
const r=auditEvidenceChain({root:".",now:"2026-11-27T00:00:00Z"});
assert.equal(r.phase,"P198");assert.equal(r.status,"BLOCKED");
assert.ok(r.blockers.includes("P196_OWNER_DECISIONS_PENDING"));
assert.ok(r.blockers.includes("P182_APPROVAL_MISSING"));
assert.ok(r.blockers.includes("P180_APPROVAL_MISSING"));
assert.ok(r.blockers.includes("P190_GENERATION_AUTHORIZATION_MISSING"));
assert.equal(r.checks.generationReceipt.status,"BLOCKED");
assert.equal(r.checks.frozenInstallReceipt.status,"BLOCKED");
assert.equal(r.checks.buildReceipt.status,"BLOCKED");
assert.ok(r.blockers.includes("REAL_PNPM_LOCKFILE_MISSING"));
assert.deepEqual(r.execution,{registryAccess:false,lockfileWrite:false,installation:false,build:false});
for(const p of ["artifacts/p198-lockfile-generation-receipt.json","artifacts/p198-frozen-install-receipt.json","artifacts/p198-build-evidence-receipt.json","artifacts/p198-evidence-receipt.schema.json","docs/runbooks/gr7-p198-lockfile-provenance-and-frozen-install.md"])assert.ok(fs.existsSync(p),p);
console.log("P198 verifier: 13/13 PASS");

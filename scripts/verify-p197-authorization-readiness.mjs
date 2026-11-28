#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import {buildAuthorizationReadiness,validateRevocations} from "./p197-authorization-readiness-lib.mjs";
const r=buildAuthorizationReadiness({root:".",now:"2026-11-27T00:00:00Z"});
assert.equal(r.phase,"P197");
assert.equal(r.status,"BLOCKED");
assert.ok(r.blockers.includes("DEPENDENCY_DECISIONS_NOT_APPROVED"));
assert.ok(r.blockers.includes("P196_APPROVAL_CHAIN_EMPTY"));
assert.ok(r.blockers.includes("REAL_PNPM_LOCKFILE_MISSING"));
assert.equal(r.execution.registryAccess,false);
assert.equal(validateRevocations({records:[]}).status,"REVOCATION_LOG_VALID");
assert.ok(fs.existsSync("artifacts/p197-revocation-log.json"));
assert.ok(fs.existsSync("artifacts/p197-authorization-readiness.schema.json"));
assert.ok(fs.existsSync("docs/runbooks/gr7-p197-approval-freshness-revocation.md"));
console.log("P197 verifier: 9/9 PASS");

#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import {validateDecisionLedger,validateExceptions,validateApprovalChain} from "./p196-decision-ledger-lib.mjs";
const inv=JSON.parse(fs.readFileSync("artifacts/p182-dependency-review-inventory.json","utf8"));
const ledger=JSON.parse(fs.readFileSync("artifacts/p196-dependency-decision-ledger.json","utf8"));
assert.equal(ledger.status,"PENDING_OWNER_DECISIONS");
assert.equal(ledger.decisions.length,inv.sharedDependencySpecDrifts.length);
assert.ok(ledger.decisions.every(x=>x.approvedVersion===null&&x.approvedSpecifier===null));
assert.equal(JSON.parse(fs.readFileSync("artifacts/p196-dependency-exceptions.json","utf8")).length,0);
assert.equal(JSON.parse(fs.readFileSync("artifacts/p196-approval-chain.json","utf8")).length,0);
assert.ok(fs.existsSync("scripts/p196-decision-ledger-audit.mjs"));
assert.ok(fs.existsSync("docs/runbooks/gr7-p196-dependency-decisions-and-approvals.md"));
console.log("P196 verifier: 7/7 PASS");

#!/usr/bin/env node
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {buildDecisionLedger,validateDecisionLedger,validateExceptions,validateApprovalChain} from "./p196-decision-ledger-lib.mjs";
let n=0;const test=(name,fn)=>{fn();n++;console.log("PASS",name)};
const inventory={inventorySha256:"a".repeat(64),packageManager:"pnpm@10.0.0",sharedDependencySpecDrifts:[
 {name:"react",distinctSpecs:["18.3.1","^18.3.1"]},{name:"vite",distinctSpecs:["^6.0.1","^6.0.5"]}
]};
const ledger=buildDecisionLedger({inventory,inventoryFileSha256:"b".repeat(64),manifestDigest:"c".repeat(64)});
const binding={inventory,inventoryFileSha256:"b".repeat(64),manifestDigest:"c".repeat(64)};
test("ledger covers every P182 drift",()=>assert.equal(ledger.decisions.length,2));
test("ledger starts pending without choosing versions",()=>assert.ok(ledger.decisions.every(x=>x.decisionStatus==="PENDING_OWNER_DECISION"&&x.approvedSpecifier===null)));
test("ledger binds semantic inventory hash",()=>assert.equal(validateDecisionLedger({ledger,...binding}).status,"PENDING_OWNER_DECISIONS"));
test("stale semantic inventory blocks",()=>assert.ok(validateDecisionLedger({ledger:{...ledger,inventorySemanticSha256:"d".repeat(64)},...binding}).errors.includes("INVENTORY_SEMANTIC_HASH_STALE")));
test("stale inventory file hash blocks",()=>assert.ok(validateDecisionLedger({ledger:{...ledger,inventoryFileSha256:"d".repeat(64)},...binding}).errors.includes("INVENTORY_FILE_HASH_STALE")));
test("manifest drift blocks",()=>assert.ok(validateDecisionLedger({ledger,...binding,manifestDigest:"d".repeat(64)}).errors.includes("PACKAGE_MANIFEST_HASH_STALE")));
test("missing decision row blocks",()=>assert.ok(validateDecisionLedger({ledger:{...ledger,decisions:ledger.decisions.slice(0,1)},...binding}).errors.includes("DECISION_COVERAGE_MISMATCH")));
test("pending decision cannot contain approval fields",()=>{const x=structuredClone(ledger);x.decisions[0].approvedVersion="1.2.3";assert.ok(validateDecisionLedger({ledger:x,...binding}).errors.some(e=>e.startsWith("PENDING_DECISION_HAS_APPROVAL_FIELDS")))});
test("approved decision requires complete human evidence",()=>{const x=structuredClone(ledger);x.decisions[0].decisionStatus="APPROVED";assert.ok(validateDecisionLedger({ledger:x,...binding}).errors.some(e=>e.startsWith("APPROVAL_FIELD_REQUIRED")))});
const lhash="e".repeat(64);
test("empty exception list is valid and does not create exceptions",()=>assert.equal(validateExceptions({exceptions:[],decisionLedgerSha256:lhash}).status,"EXCEPTIONS_VALIDATION_PASS"));
const exception={exceptionId:"EX-1",package:"react",scope:"apps/customer-mobile",justification:"temporary compatibility",owner:"owner",changeReference:"CHG-1",createdAt:"2026-11-27T00:00:00Z",expiresAt:"2026-12-27T00:00:00Z",status:"PENDING",decisionLedgerSha256:lhash};
test("exception requires current ledger binding",()=>assert.ok(validateExceptions({exceptions:[{...exception,decisionLedgerSha256:"f".repeat(64)}]}).errors.some(e=>e.includes("LEDGER_BINDING_MISMATCH"))));
test("expired exception is rejected",()=>assert.ok(validateExceptions({exceptions:[{...exception,expiresAt:"2026-10-01T00:00:00Z"}],decisionLedgerSha256:lhash,now:"2026-11-27T00:00:00Z"}).errors.some(e=>e.startsWith("EXCEPTION_EXPIRED"))));
test("approval chain detects tampering",()=>{const e={entryId:"A1",sequence:1,previousEntrySha256:"GENESIS",decisionLedgerSha256:lhash,inventoryFileSha256:"b".repeat(64),packageManifestsSha256:"c".repeat(64),status:"SUBMITTED",actor:"reviewer",role:"owner",changeReference:"CHG-1",recordedAt:"2026-11-27T00:00:00Z"};e.entrySha256=crypto.createHash("sha256").update(JSON.stringify(e)).digest("hex");const good=validateApprovalChain({chain:[e],ledgerSha256:lhash,inventoryFileSha256:"b".repeat(64),manifestDigest:"c".repeat(64)});assert.equal(good.status,"CHAIN_INTEGRITY_PASS_PENDING_IDENTITY_VERIFICATION");const bad=validateApprovalChain({chain:[{...e,status:"APPROVED"}],ledgerSha256:lhash,inventoryFileSha256:"b".repeat(64),manifestDigest:"c".repeat(64)});assert.ok(bad.errors.includes("ENTRY_HASH_MISMATCH:A1"))});
test("empty approval chain remains blocked",()=>assert.ok(validateApprovalChain({chain:[],ledgerSha256:lhash,inventoryFileSha256:"b".repeat(64),manifestDigest:"c".repeat(64)}).errors.includes("APPROVAL_CHAIN_EMPTY")));
console.log(`P196 contract tests: ${n}/14 PASS`);

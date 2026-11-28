#!/usr/bin/env node
import assert from "node:assert/strict";
import {reviewLockfileState,sha256} from "./p191-lockfile-impact-lib.mjs";
let passed=0;
const test=(name,fn)=>{fn();passed++;console.log(`PASS ${name}`)};
const base={lockfilePresent:true,receipt:{outcome:"GENERATED_PENDING_REVIEW",lockfileSha256:"a",packageManager:"pnpm@10.0.0",lifecycleScripts:"DISABLED",authorizationSha256:"auth",dependencyInventorySha256:"inv"},authorization:{status:"AUTHORIZED",fileSha256:"auth",packageManifestsSha256:"manifest",networkAccessApproved:true,rollbackPlanConfirmed:true},lockfileSha256:"a",manifestDigest:"manifest",inventoryFileSha256:"inv",p182ApprovalSha256:"p182",p180Approval:{status:"APPROVED"}};
test("valid evidence chain reaches install preflight",()=>assert.equal(reviewLockfileState(base).status,"READY_FOR_INSTALL_PREFLIGHT"));
test("missing lockfile blocks",()=>assert.ok(reviewLockfileState({...base,lockfilePresent:false}).issues.includes("REAL_LOCKFILE_MISSING")));
test("receipt hash mismatch blocks",()=>assert.ok(reviewLockfileState({...base,lockfileSha256:"b"}).issues.includes("RECEIPT_LOCKFILE_HASH_MISMATCH")));
test("manifest drift after authorization blocks",()=>assert.ok(reviewLockfileState({...base,manifestDigest:"changed"}).issues.includes("PACKAGE_MANIFESTS_CHANGED_AFTER_AUTHORIZATION")));
test("missing owner authorization blocks",()=>assert.ok(reviewLockfileState({...base,authorization:null}).issues.includes("OWNER_GENERATION_AUTHORIZATION_MISSING")));
test("unapproved P180 evidence blocks",()=>assert.ok(reviewLockfileState({...base,p180Approval:{status:"PENDING"}}).issues.includes("P180_LOCKFILE_APPROVAL_MISSING")));
test("lifecycle scripts must be disabled",()=>assert.ok(reviewLockfileState({...base,receipt:{...base.receipt,lifecycleScripts:"ENABLED"}}).issues.includes("LIFECYCLE_SCRIPTS_NOT_CONFIRMED_DISABLED")));
test("network approval is mandatory",()=>assert.ok(reviewLockfileState({...base,authorization:{...base.authorization,networkAccessApproved:false}}).issues.includes("NETWORK_APPROVAL_MISSING")));
test("rollback confirmation is mandatory",()=>assert.ok(reviewLockfileState({...base,authorization:{...base.authorization,rollbackPlanConfirmed:false}}).issues.includes("ROLLBACK_CONFIRMATION_MISSING")));
test("P182 approval is mandatory",()=>assert.ok(reviewLockfileState({...base,p182ApprovalSha256:null}).issues.includes("P182_APPROVAL_MISSING")));
test("hash helper produces SHA-256",()=>assert.equal(sha256("abc"),"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"));
console.log(`P191 contract tests: ${passed}/11 PASS`);

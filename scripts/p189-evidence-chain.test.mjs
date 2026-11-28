#!/usr/bin/env node
import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
function validateInstallEvidence(evidence,{lockBytes,approvalBytes}){
 const errors=[];
 if(!evidence) return ["P181 frozen-install evidence missing"];
 if(evidence.phase!=="P181")errors.push("phase");
 if(evidence.outcome!=="PASS"||evidence.exitCode!==0)errors.push("outcome");
 if(evidence.lifecycleScripts!=="DISABLED")errors.push("lifecycle");
 if(evidence.lockfileSha256!==sha(lockBytes))errors.push("lockfile-hash");
 if(evidence.approvalEvidenceSha256!==sha(approvalBytes))errors.push("approval-hash");
 if(evidence.packageManager!=="pnpm@10.0.0")errors.push("package-manager");
 return errors;
}
const lock=Buffer.from("lockfileVersion: '9.0'\\n"),approval=Buffer.from('{"reviewStatus":"approved"}');
const good={phase:"P181",outcome:"PASS",exitCode:0,lifecycleScripts:"DISABLED",lockfileSha256:sha(lock),approvalEvidenceSha256:sha(approval),packageManager:"pnpm@10.0.0"};
test("valid frozen-install evidence binds both exact hashes",()=>assert.deepEqual(validateInstallEvidence(good,{lockBytes:lock,approvalBytes:approval}),[]));
test("missing evidence is rejected",()=>assert.ok(validateInstallEvidence(null,{lockBytes:lock,approvalBytes:approval}).length));
test("failed install is rejected",()=>assert.ok(validateInstallEvidence({...good,outcome:"FAIL",exitCode:1},{lockBytes:lock,approvalBytes:approval}).includes("outcome")));
test("lifecycle scripts enabled is rejected",()=>assert.ok(validateInstallEvidence({...good,lifecycleScripts:"ENABLED"},{lockBytes:lock,approvalBytes:approval}).includes("lifecycle")));
test("changed lockfile is rejected",()=>assert.ok(validateInstallEvidence(good,{lockBytes:Buffer.from("changed"),approvalBytes:approval}).includes("lockfile-hash")));
test("changed owner approval is rejected",()=>assert.ok(validateInstallEvidence(good,{lockBytes:lock,approvalBytes:Buffer.from("changed")}).includes("approval-hash")));
test("wrong package manager is rejected",()=>assert.ok(validateInstallEvidence({...good,packageManager:"pnpm@9"}, {lockBytes:lock,approvalBytes:approval}).includes("package-manager")));

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const root=new URL("../src/",import.meta.url);
const readiness=fs.readFileSync(new URL("commerce/dispute-evidence-readiness.ts",root),"utf8");
const evidence=fs.readFileSync(new URL("commerce/dispute-provider-evidence-service.ts",root),"utf8");
const dispute=fs.readFileSync(new URL("commerce/dispute-service.ts",root),"utf8");
const storage=fs.readFileSync(new URL("billing/refund-dispute-evidence-storage-contract.ts",root),"utf8");
test("P694 preserves fail-closed evidence deadlines and bounded provider diagnostics",()=>{
 assert.ok(readiness.includes("deadlineInvalid"));
 assert.ok(readiness.includes("!deadlineInvalid"));
 assert.ok(evidence.includes('if(ready.deadlineInvalid)fail("DISPUTE_EVIDENCE_DEADLINE_INVALID",409)'));
 assert.ok(dispute.includes('if(readiness.deadlineInvalid)fail("DISPUTE_EVIDENCE_DEADLINE_INVALID",409)'));
 assert.ok(dispute.includes('if(!Number.isFinite(deadline))fail("DISPUTE_EVIDENCE_DEADLINE_INVALID")'));
 assert.equal((evidence.match(/\\u007f-\\u009f\\u2028\\u2029/g)||[]).length,2);
 assert.ok(storage.includes("Number.isSafeInteger(Number(declaredLength))"));
 assert.ok(storage.includes("await reader.cancel()"));
 assert.ok(storage.includes("\\u007f-\\u009f\\u2028\\u2029"));
});

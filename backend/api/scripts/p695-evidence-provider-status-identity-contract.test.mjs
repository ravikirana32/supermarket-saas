import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const source=fs.readFileSync(new URL("../src/billing/refund-dispute-evidence-provider-client.ts",import.meta.url),"utf8");
test("P695 requires exact provider submission identity on every successful status lookup",()=>{
 assert.ok(source.includes('if(body.submissionId!==input.providerSubmissionId)throw Object.assign(new Error("PROVIDER_EVIDENCE_STATUS_IDENTITY_MISMATCH"),{statusCode:409})'));
 assert.ok(!source.includes('if(body.submissionId!==undefined&&body.submissionId!==input.providerSubmissionId)'));
});

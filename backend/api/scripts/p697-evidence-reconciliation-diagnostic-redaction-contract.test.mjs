import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const source=fs.readFileSync(new URL("../src/commerce/dispute-provider-evidence-service.ts",import.meta.url),"utf8");
test("P697 dispatch and reconciliation persist only sanitized provider diagnostics",()=>{
 assert.ok(source.includes("sanitizeEvidenceProviderDiagnostic(error?.message)??\"PROVIDER_EVIDENCE_SUBMISSION_FAILED\""));
 assert.ok(source.includes("sanitizeEvidenceProviderDiagnostic(error?.message)??\"PROVIDER_EVIDENCE_STATUS_UNKNOWN\""));
 assert.equal((source.match(/sanitizeEvidenceProviderDiagnostic\(error\?\.message\)/g)??[]).length,2);
});

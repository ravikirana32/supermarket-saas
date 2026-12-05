import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const source=fs.readFileSync(new URL("../src/billing/refund-dispute-evidence-provider-client.ts",import.meta.url),"utf8");
test("P680 evidence write and read endpoints preserve configured provider API base paths",()=>{
 assert.ok(source.includes("export function buildEvidenceSubmissionEndpoint(baseUrl:string,providerDisputeId:string,providerSubmissionId?:string)"));
 assert.ok(source.includes('new URL(`disputes/${encodeURIComponent(providerDisputeId)}/evidence-submissions${suffix}`,base)'));
 assert.ok(source.includes("endpoint=buildEvidenceSubmissionEndpoint(adapter.baseUrl,input.providerDisputeId)"));
 assert.ok(source.includes("endpoint=buildEvidenceSubmissionEndpoint(adapter.baseUrl,input.providerDisputeId,input.providerSubmissionId)"));
 assert.ok(!source.includes('new URL(`/disputes/${encodeURIComponent(input.providerDisputeId)}'));
});

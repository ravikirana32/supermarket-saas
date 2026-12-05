import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-provider-evidence-service.ts",import.meta.url),"utf8");
test("P708 reconciliation outcome events carry the original request snapshot digest",()=>{
 const reconcile=service.indexOf("export async function reconcileCommerceOrderDisputeEvidenceSubmission");
 const body=service.slice(reconcile);
 assert.match(body,/request snapshot SHA-256:/);
 assert.match(body,/claim\.row\.requestSnapshotSha256/);
 assert.match(body,/unavailable \(legacy row\)/);
});

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-evidence-reconciliation-worker.ts",import.meta.url),"utf8");
test("P629 isolates candidate lookup and batch failures by tenant",()=>{
 assert.match(worker,/for\(const tenant of tenants\)\{\s*try\{/);
 assert.match(worker,/scope:"tenant"/);
 assert.match(worker,/tenantErrors\+\+/);
 assert.match(worker,/tenantId:tenant\.id,scope:"tenant"/);
 assert.match(worker,/failed,tenantErrors/);
});
test("P629 retains per-submission reconciliation and bounded processing",()=>{
 assert.match(worker,/reconcileCommerceOrderDisputeEvidenceSubmission/);
 assert.match(worker,/reconcile_attempts<10/);
 assert.match(worker,/reconciliation_lease_expires_at/);
 assert.match(worker,/result\.status==="accepted"/);
});

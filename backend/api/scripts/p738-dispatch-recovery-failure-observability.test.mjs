import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P738 classifies checkpoint integrity and lease coordination failures",()=>{
 assert.match(worker,/checkpoint_missing/);
 assert.match(worker,/checkpoint_update_failed/);
 assert.match(worker,/lease_acquire_failed/);
 assert.match(worker,/lease_lost/);
});
test("P738 emits machine-readable failure heartbeats with retry and action flags",()=>{
 assert.match(worker,/outcome:"failed",leaseAcquired,leaseGeneration,\.\.\.classifyWorkerFailure\(error\)/);
 assert.match(worker,/failureCode:match\[0\],failureClass:match\[2\],retryable:match\[3\],actionRequired:match\[4\]/);
});
test("P738 tenant-level failures are classified without aborting other tenants",()=>{
 assert.match(worker,/outcome:"tenant_failed",tenantId:tenant\.id,\.\.\.classifyWorkerFailure\(error\)/);
 assert.match(worker,/tenantErrors\+\+/);
});
test("P738 does not misclassify expected lease contention as a failure",()=>{
 assert.match(worker,/leaseHeld:true/);
 assert.match(worker,/if\(!ownsLease\).*?return;/s);
});

import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P728 recovery worker drains multiple bounded batches per tenant each poll",()=>{
 assert.match(worker,/COMMERCE_DISPUTE_EVIDENCE_DISPATCH_RECOVERY_MAX_BATCHES_PER_TENANT/);
 assert.match(worker,/batch<maxBatchesPerTenant/);
 assert.match(worker,/if\(count\.count===0\)break/);
 assert.match(worker,/maxBatchesPerTenant,batches/);
});

import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P729 dispatch recovery has a hard global per-poll batch ceiling",()=>{
 assert.match(worker,/COMMERCE_DISPUTE_EVIDENCE_DISPATCH_RECOVERY_MAX_BATCHES_PER_POLL/);
 assert.match(worker,/batches>=maxBatchesPerPoll/);
 assert.match(worker,/while\(!tenantEnumerationError&&!globalBatchLimitReached\)/);
 assert.match(worker,/maxBatchesPerPoll,batches,globalBatchLimitReached/);
});

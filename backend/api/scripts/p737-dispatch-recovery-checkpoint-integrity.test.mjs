import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P737 distinguishes a missing durable checkpoint from ordinary lease contention",()=>{
 assert.match(worker,/if\(!rows\.length\)\{[\s\S]*?SELECT lease_owner,lease_expires_at FROM commerce\.commerce_worker_checkpoints WHERE worker_key=:workerKey/);
 assert.match(worker,/if\(!checkpoint\.length\)throw new Error\("COMMERCE_DISPUTE_EVIDENCE_RECOVERY_CHECKPOINT_MISSING"\)/);
});
test("P737 treats only a live foreign lease as expected contention",()=>{
 assert.match(worker,/activeOwner&&activeOwner!==workerInstanceId&&expiresAt>Date\.now\(\)\)return false/);
 assert.match(worker,/COMMERCE_DISPUTE_EVIDENCE_RECOVERY_LEASE_ACQUIRE_FAILED/);
});
test("P737 keeps contention idle and missing checkpoint fail-closed before scanning tenants",()=>{
 assert.match(worker,/if\(!ownsLease\)\{[\s\S]*?leaseHeld:true[\s\S]*?return;\}/);
 assert.match(worker,/if\(!cursorLoaded\)await loadTenantCursor\(\)/);
});

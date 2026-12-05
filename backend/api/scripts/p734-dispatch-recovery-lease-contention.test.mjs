import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P734 reports lease contention as an idle heartbeat rather than a worker failure",()=>{
 assert.match(worker,/if\(!ownsLease\)\{process\.stdout\.write\(JSON\.stringify\(\{worker:.*leaseAcquired:false,leaseHeld:true/);
 assert.match(worker,/leaseAcquired:true,leaseHeld:false/);
});
test("P734 treats loss of lease during a batch loop as a fenced worker failure",()=>{
 assert.match(worker,/if\(!await acquireOrRenewLease\(\)\)throw new Error\("COMMERCE_DISPUTE_EVIDENCE_RECOVERY_LEASE_LOST"\)/);
});
test("P734 does not load or scan tenants when another instance owns the lease",()=>{
 assert.match(worker,/if\(!ownsLease\)\{[\s\S]*?return;\}\s*if\(!cursorLoaded\)await loadTenantCursor\(\)/);
});

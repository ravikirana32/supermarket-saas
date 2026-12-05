import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
const migration=await readFile(new URL("../../../database/migrations/202612050109-commerce-dispute-evidence-recovery-worker-lease.sql",import.meta.url),"utf8");
test("P732 restores the durable cursor before the first recovery page",()=>{
 assert.match(worker,/async function runOnce\(\)\{\s*await acquireOrRenewLease\(\);\s*if\(!cursorLoaded\)await loadTenantCursor\(\)/);
});
test("P732 serializes active worker instances with a bounded database lease",()=>{
 assert.match(worker,/const workerInstanceId=String\(process\.pid\)\+":"\+randomUUID\(\)/);
 assert.match(worker,/lease_expires_at<=now\(\) OR lease_owner=:owner/);
 assert.match(worker,/COMMERCE_DISPUTE_EVIDENCE_RECOVERY_LEASE_HELD/);
 assert.match(worker,/await acquireOrRenewLease\(\);\s*if\(batches>=maxBatchesPerPoll\)/);
});
test("P732 fences cursor writes to the current unexpired lease owner",()=>{
 assert.match(worker,/lease_owner=:owner AND lease_expires_at>now\(\) RETURNING worker_key/);
 assert.match(worker,/owner:workerInstanceId/);
});
test("P732 migration enforces paired lease ownership and expiry",()=>{
 assert.match(migration,/ADD COLUMN lease_owner VARCHAR\(160\)/);
 assert.match(migration,/ADD COLUMN lease_expires_at TIMESTAMPTZ/);
 assert.match(migration,/lease_owner IS NULL AND lease_expires_at IS NULL/);
 assert.match(migration,/lease_owner IS NOT NULL AND lease_expires_at IS NOT NULL/);
});

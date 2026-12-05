import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
const migration=await readFile(new URL("../../../database/migrations/202612050110-commerce-dispute-evidence-recovery-lease-generation.sql",import.meta.url),"utf8");
test("P736 increments a monotonic fencing generation when lease ownership changes",()=>{
 assert.match(worker,/lease_generation=lease_generation\+CASE WHEN lease_owner IS DISTINCT FROM :owner THEN 1 ELSE 0 END/);
 assert.match(worker,/leaseGeneration=Number\(rows\[0\]\.lease_generation\)/);
});
test("P736 fences checkpoint writes by both owner and generation",()=>{
 assert.match(worker,/lease_owner=:owner AND lease_generation=:generation AND lease_expires_at>now\(\)/);
 assert.match(worker,/generation:leaseGeneration/);
});
test("P736 exposes the fencing generation in the recovery heartbeat",()=>{
 assert.match(worker,/leaseGeneration,cursorPresent:tenantCursor!==null/);
});
test("P736 migration initializes a non-negative fencing generation",()=>{
 assert.match(migration,/ADD COLUMN lease_generation BIGINT NOT NULL DEFAULT 0/);
 assert.match(migration,/CHECK \(lease_generation >= 0\)/);
});

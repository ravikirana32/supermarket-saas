import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
const migration=await readFile(new URL("../../../database/migrations/202612050108-commerce-dispute-evidence-recovery-durable-cursor.sql",import.meta.url),"utf8");
test("P731 restores the recovery tenant cursor from a durable checkpoint",()=>{
 assert.match(worker,/async function loadTenantCursor\(\)/);
 assert.match(worker,/SELECT last_tenant_id::text AS last_tenant_id FROM commerce\.commerce_worker_checkpoints/);
 assert.match(worker,/if\(!cursorLoaded\)await loadTenantCursor\(\)/);
});
test("P731 persists cursor advancement and full-cycle reset",()=>{
 assert.match(worker,/async function saveTenantCursor\(\)/);
 assert.match(worker,/await saveTenantCursor\(\)/);
 assert.match(worker,/completed_cycles=completed_cycles\+CASE WHEN CAST\(:cursor AS uuid\) IS NULL THEN 1 ELSE 0 END/);
 assert.match(worker,/if\(!tenants\.length\)\{if\(tenantCursor!==null\)\{tenantCursor=null;await saveTenantCursor\(\);\}\}/);
});
test("P731 uses a nullable UUID cursor instead of comparing UUIDs to an empty string",()=>{
 assert.match(worker,/\(:tenantCursor IS NULL OR id>CAST\(:tenantCursor AS uuid\)\)/);
 assert.doesNotMatch(worker,/let tenantCursor=""/);
});
test("P731 migration seeds exactly one durable worker checkpoint",()=>{
 assert.match(migration,/CREATE TABLE commerce\.commerce_worker_checkpoints/);
 assert.match(migration,/worker_key VARCHAR\(120\) PRIMARY KEY/);
 assert.match(migration,/REFERENCES tenant\.tenants\(id\) ON DELETE SET NULL/);
 assert.match(migration,/commerce-dispute-evidence-dispatch-recovery',NULL/);
});

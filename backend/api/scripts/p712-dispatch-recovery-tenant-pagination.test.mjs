import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P712 recovery worker pages active tenants with a stable keyset cursor",()=>{
 assert.match(worker,/COMMERCE_DISPUTE_EVIDENCE_DISPATCH_RECOVERY_TENANT_PAGE_SIZE/);
 assert.match(worker,/id>:lastTenantId ORDER BY id LIMIT :tenantPageSize/);
 assert.match(worker,/lastTenantId=tenants\[tenants\.length-1\]\.id/);
 assert.match(worker,/tenantPageSize,tenantCount/);
});

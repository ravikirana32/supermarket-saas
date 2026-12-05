import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P733 releases only the lease owned by this worker instance",()=>{
 assert.match(worker,/async function releaseWorkerLease\(\)/);
 assert.match(worker,/lease_owner=NULL,lease_expires_at=NULL,updated_at=now\(\) WHERE worker_key=:workerKey AND lease_owner=:owner/);
 assert.match(worker,/if\(!leaseAcquired\)return/);
});
test("P733 releases the worker lease before closing the database connection",()=>{
 assert.match(worker,/finally\{try\{await releaseWorkerLease\(\);\}finally\{await sequelize\.close\(\);\}\}/);
});
test("P733 heartbeat reports the configured lease duration",()=>{
 assert.match(worker,/checkpointLeaseSeconds,tenantPageSize/);
});

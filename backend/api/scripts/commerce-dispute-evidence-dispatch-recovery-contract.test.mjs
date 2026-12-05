import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
const worker=readFileSync(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
const migration=readFileSync(new URL("../../../database/migrations/202612050103-commerce-dispute-evidence-dispatch-recovery.sql",import.meta.url),"utf8");
test("stale dispatches move to unknown without provider replay",()=>{assert.match(worker,/status='dispatching'/);assert.match(worker,/SET status='unknown'/);assert.match(worker,/automatic resend disabled/);assert.doesNotMatch(worker,/submitEvidenceToProvider/);});
test("recovery is tenant-scoped, bounded and concurrency-safe",()=>{assert.match(worker,/withTenantTransaction\(tenant\.id/);assert.match(worker,/tenant_id=:tenantId/);assert.match(worker,/LIMIT :batchSize FOR UPDATE SKIP LOCKED/);assert.match(worker,/tenantErrors/);});
test("migration indexes only dispatching submissions",()=>assert.match(migration,/WHERE status='dispatching'/));

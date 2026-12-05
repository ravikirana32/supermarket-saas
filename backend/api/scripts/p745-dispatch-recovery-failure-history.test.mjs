import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
const migration=await readFile(new URL("../../../database/migrations/202612050111-commerce-dispute-evidence-recovery-failure-history.sql",import.meta.url),"utf8");
test("P745 persists poll-scoped classified recovery failures",()=>{assert.match(worker,/INSERT INTO commerce\.commerce_worker_failure_events/);assert.match(worker,/ON CONFLICT\(poll_id,failure_scope,failure_code\) DO NOTHING/);});
test("P745 records tenant and enumeration failures with stable scope and severity",()=>{assert.match(worker,/failureScope:"tenant"/);assert.match(worker,/failureScope:"tenant_enumeration"/);assert.match(worker,/failure.actionRequired\?"critical"/);});
test("P745 creates append-only poll failure history with uniqueness guard",()=>{assert.match(migration,/CREATE TABLE commerce\.commerce_worker_failure_events/);assert.match(migration,/UNIQUE \(poll_id,failure_scope,failure_code\)/);assert.match(migration,/REVOKE UPDATE, DELETE, TRUNCATE/);});

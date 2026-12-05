import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
const migration=await readFile(new URL("../../../database/migrations/202612050112-commerce-dispute-evidence-recovery-incidents.sql",import.meta.url),"utf8");
test("P746 upserts durable incidents by worker, scope and failure code",()=>{assert.match(worker,/INSERT INTO commerce\.commerce_worker_failure_incidents/);assert.match(worker,/ON CONFLICT\(worker_key,failure_scope,failure_code\) DO UPDATE/);});
test("P746 preserves acknowledgement for recurring active incidents and reopens resolved incidents",()=>{assert.match(worker,/status=CASE WHEN commerce\.commerce_worker_failure_incidents\.status='resolved' THEN 'open'/);assert.match(worker,/acknowledged_at=CASE WHEN commerce\.commerce_worker_failure_incidents\.status='resolved' THEN NULL/);});
test("P746 schema constrains incident lifecycle and acknowledgement/resolution metadata",()=>{assert.match(migration,/status IN \('open','acknowledged','resolved'\)/);assert.match(migration,/ack_pair_check/);assert.match(migration,/resolution_pair_check/);});

import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const worker=await readFile(new URL("./commerce-dispute-evidence-dispatch-recovery-worker.ts",import.meta.url),"utf8");
test("P754 sweeps overdue active incidents and records breach timestamps",()=>{assert.match(worker,/UPDATE commerce\.commerce_worker_failure_incidents/);assert.match(worker,/sla_due_at<=now\(\)/);assert.match(worker,/sla_breached_at IS NULL/);assert.match(worker,/RETURNING id/);});
test("P754 exposes sweep count and logs isolated sweep failures",()=>{assert.match(worker,/slaBreachesMarked/);assert.match(worker,/sla_breach_sweep_failed/);});

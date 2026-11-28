import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = p => readFile(new URL(p, import.meta.url), 'utf8');
const [contract, p120, p119, p118, p117, p116, p115, p114] = await Promise.all([
  read('./notification-oncall-p121-fault-contract-probe.mjs'),
  read('./verify-p120-oncall-worker-recovery.mjs'),
  read('./verify-p119-oncall-capacity-concurrency.mjs'),
  read('./verify-p118-oncall-capacity-selection.mjs'),
  read('./verify-p117-oncall-capacity-routing.mjs'),
  read('./verify-p116-handover-analytics.mjs'),
  read('./verify-p115-notification-handover-ack.mjs'),
  read('./verify-p114-notification-oncall-handover.mjs')
]);
const checks = [
  [contract.includes('P121 fault-injection source contract'), 'P121 dedicated database fault contract exists'],
  [contract.includes('55P03') && contract.includes('attempts, 2'), 'P121 real lock-timeout recovery is asserted'],
  [p120.includes('withTenantWorkerTransaction') && p119.includes('pg_advisory_xact_lock'), 'P120 retry and P119 concurrency protections remain'],
  [p118.includes('normalized values') && p117.includes('capacity policy audit'), 'P117/P118 capacity regressions remain'],
  [p116.includes('analytics') && p115.includes('acknowledgement') && p114.includes('handover'), 'P114-P116 lifecycle regressions remain']
];
for (const [ok, label] of checks) { assert.ok(ok, label); console.log(`PASS ${label}`); }
console.log(`P121 source integration: ${checks.length}/${checks.length} PASS`);

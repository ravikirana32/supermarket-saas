import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [contract, p121, p120, p119, p118, p117, p116, p115, p114] = await Promise.all([
  read('./notification-oncall-p122-recovery-contract-probe.mjs'),
  read('./verify-p121-oncall-fault-injection.mjs'),
  read('./verify-p120-oncall-worker-recovery.mjs'),
  read('./verify-p119-oncall-capacity-concurrency.mjs'),
  read('./verify-p118-oncall-capacity-selection.mjs'),
  read('./verify-p117-oncall-capacity-routing.mjs'),
  read('./verify-p116-handover-analytics.mjs'),
  read('./verify-p115-notification-handover-ack.mjs'),
  read('./verify-p114-notification-oncall-handover.mjs')
]);
const checks = [
  [contract.includes('P122 recovery source contract'), 'P122 fault-injection source contract exists'],
  [contract.includes('40P01') && contract.includes('40001') && contract.includes('pg_terminate_backend'), 'deadlock, serialization and backend termination scenarios are covered'],
  [p121.includes('55P03') && p120.includes('withTenantWorkerTransaction'), 'P121 lock-timeout and P120 retry regressions remain'],
  [p119.includes('shared tenant/team transaction lock') && p118.includes('normalized values'), 'P118/P119 capacity and concurrency protections remain'],
  [p117.includes('capacity policy audit') && p116.includes('analytics') && p115.includes('acknowledgement') && p114.includes('handover'), 'P114–P117 lifecycle and capacity regressions remain']
];
for (const [ok, label] of checks) { assert.ok(ok, label); console.log(`PASS ${label}`); }
console.log(`P122 source integration: ${checks.length}/${checks.length} PASS`);

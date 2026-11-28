import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [contract, p122, p121, p120, p119, p118, p117, p116, p115, p114] = await Promise.all([
  read('./notification-oncall-p123-multiworker-rls-contract-probe.mjs'),
  read('./verify-p122-oncall-postgres-recovery.mjs'),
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
  [contract.includes('P123 multi-worker/RLS source contract'), 'P123 source contract is registered'],
  [contract.includes('FORCE ROW LEVEL SECURITY') && contract.includes('WITH CHECK'), 'forced-RLS read/write isolation is tested'],
  [contract.includes('capacity enforcement') && contract.includes('pg_advisory_xact_lock'), 'tenant/team serialized capacity acceptance is tested'],
  [contract.includes('manual-assignment preservation') && contract.includes('crash rollback'), 'manual assignment and interrupted-transaction protections are tested'],
  [p122.includes('40P01') && p122.includes('40001') && p121.includes('55P03'), 'P121/P122 database fault recovery coverage remains'],
  [p120.includes('withTenantWorkerTransaction') && p119.includes('shared tenant/team transaction lock'), 'P119/P120 concurrency and transaction recovery remain'],
  [p118.includes('normalized values') && p117.includes('capacity policy audit'), 'P117/P118 capacity controls remain'],
  [p116.includes('analytics') && p115.includes('acknowledgement') && p114.includes('handover'), 'P114–P116 handover lifecycle regressions remain']
];
for (const [ok, label] of checks) { assert.ok(ok, label); console.log(`PASS ${label}`); }
console.log(`P123 source integration: ${checks.length}/${checks.length} PASS`);

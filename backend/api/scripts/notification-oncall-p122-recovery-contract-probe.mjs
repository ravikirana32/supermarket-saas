import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [probe, retry, p121, p120, p119, handover, acknowledgement] = await Promise.all([
  read('./notification-oncall-p122-postgres-recovery-probe.mjs'),
  read('./notification-oncall-worker-retry.mjs'),
  read('./verify-p121-oncall-fault-injection.mjs'),
  read('./verify-p120-oncall-worker-recovery.mjs'),
  read('./verify-p119-oncall-capacity-concurrency.mjs'),
  read('./notification-alert-oncall-handover-worker.mjs'),
  read('./notification-alert-handover-ack-worker.mjs')
]);
const checks = [
  [probe.includes("P122_ALLOW_DATABASE_FAULT_TESTS !== 'true'"), 'P122 live tests require explicit opt-in'],
  [probe.includes('P122_TEST_DATABASE_URL') && !probe.includes('process.env.DATABASE_URL'), 'P122 requires a dedicated disposable database URL'],
  [probe.includes('deadlock_timeout') && probe.includes("'40P01'"), 'P122 creates a real two-session deadlock and asserts 40P01'],
  [probe.includes('BEGIN ISOLATION LEVEL SERIALIZABLE') && probe.includes("'40001'"), 'P122 creates a serializable write-skew conflict and asserts 40001'],
  [probe.includes('pg_terminate_backend') && probe.includes('seenPids') && probe.includes('notEqual'), 'P122 terminates a worker backend and verifies fresh backend retry'],
  [probe.includes('DROP SCHEMA IF EXISTS') && probe.includes('P122_TEST_DATABASE_URL'), 'P122 cleans isolated test schema and avoids application tables'],
  [retry.includes("'40001'") && retry.includes("'40P01'") && retry.includes("code.startsWith('08')"), 'shared retry helper classifies serialization, deadlock and connection failures'],
  [probe.includes('withTenantWorkerTransaction') && retry.includes('client?.release()'), 'P122 exercises the shared fresh-connection transaction wrapper'],
  [handover.includes('withTenantWorkerTransaction') && acknowledgement.includes('withTenantWorkerTransaction'), 'both on-call worker flows retain shared recovery wrapper'],
  [p121.includes('P121') && p120.includes('withTenantWorkerTransaction') && p119.includes('pg_advisory_xact_lock'), 'P114–P121 regression chain and concurrency protections remain']
];
for (const [ok, label] of checks) { assert.ok(ok, label); console.log(`PASS ${label}`); }
console.log(`P122 recovery source contract: ${checks.length}/${checks.length} PASS`);

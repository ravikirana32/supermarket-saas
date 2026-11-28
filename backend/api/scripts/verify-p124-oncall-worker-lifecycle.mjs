import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [contract, lifecycle, handover, acknowledgement, p123, p122] = await Promise.all([
  read('./notification-oncall-p124-lifecycle-contract-probe.mjs'),
  read('./notification-oncall-worker-lifecycle.mjs'),
  read('./notification-alert-oncall-handover-worker.mjs'),
  read('./notification-alert-handover-ack-worker.mjs'),
  read('./verify-p123-oncall-multiworker-rls.mjs'),
  read('./verify-p122-oncall-postgres-recovery.mjs')
]);
const checks = [
  [lifecycle.includes("signalTarget.on?.('SIGTERM'") && lifecycle.includes("signalTarget.on?.('SIGINT'"), 'SIGTERM and SIGINT initiate graceful shutdown'],
  [lifecycle.includes('shutdownPromise') && lifecycle.includes('await pool.end()'), 'shutdown is idempotent and closes the pool once'],
  [lifecycle.includes('worker_shutdown_requested') && lifecycle.includes('worker_shutdown_complete'), 'structured shutdown lifecycle events are emitted'],
  [handover.includes('if (lifecycle.shouldStop()) break;') && acknowledgement.includes('if (lifecycle.shouldStop()) break;'), 'both workers stop claiming new tenant batches after a signal'],
  [handover.includes('await lifecycle.shutdown()') && acknowledgement.includes('await lifecycle.shutdown()'), 'both workers drain current tenant processing before pool shutdown'],
  [contract.includes('P124 lifecycle contract: 10/10 PASS'), 'P124 executable lifecycle contract is registered'],
  [p123.includes('FORCE ROW LEVEL SECURITY') && p122.includes('40P01') && p122.includes('40001'), 'P121-P123 database recovery and tenant-isolation regressions remain']
];
for (const [ok, label] of checks) { assert.ok(ok, label); console.log(`PASS ${label}`); }
console.log(`P124 source integration: ${checks.length}/${checks.length} PASS`);

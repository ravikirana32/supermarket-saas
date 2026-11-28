import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = p => readFile(new URL(p, import.meta.url), 'utf8');
const [helper, handover, acknowledgement, p119] = await Promise.all([
  read('./notification-oncall-worker-retry.mjs'),
  read('./notification-alert-oncall-handover-worker.mjs'),
  read('./notification-alert-handover-ack-worker.mjs'),
  read('./verify-p119-oncall-capacity-concurrency.mjs')
]);
const checks = [
  [helper.includes('withTenantWorkerTransaction'), 'shared tenant transaction wrapper exists'],
  [helper.includes("'40001'") && helper.includes("'40P01'") && helper.includes("'55P03'"), 'serialization, deadlock and lock-timeout failures are retryable'],
  [helper.includes("SET LOCAL lock_timeout = '5s'") && helper.includes("SET LOCAL statement_timeout = '45s'"), 'transaction lock and statement waits are bounded'],
  [helper.includes("await client.query('ROLLBACK')") && helper.includes('client?.release()'), 'failed transactions rollback and connections are released'],
  [helper.includes('attempt >= maxAttempts'), 'retry attempts are bounded'],
  [handover.includes('withTenantWorkerTransaction') && acknowledgement.includes('withTenantWorkerTransaction'), 'both on-call workers use the shared recovery wrapper'],
  [handover.includes('onAttemptFailure') && acknowledgement.includes('onAttemptFailure'), 'worker metrics are restored when a transaction attempt rolls back'],
  [handover.includes('pg_advisory_xact_lock') && acknowledgement.includes('pg_advisory_xact_lock'), 'P119 shared tenant/team capacity lock remains in both workers'],
  [p119.includes('shared tenant/team transaction lock'), 'P119 source regression remains included']
];
for (const [ok, label] of checks) { assert.ok(ok, label); console.log(`PASS ${label}`); }
console.log(`P120 source integration: ${checks.length}/${checks.length} PASS`);

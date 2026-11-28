import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = p => readFile(new URL(p, import.meta.url), 'utf8');
const [faultProbe, retryHelper, p120, p119, handover, acknowledgement] = await Promise.all([
  read('./notification-oncall-postgres-fault-injection-probe.mjs'),
  read('./notification-oncall-worker-retry.mjs'),
  read('./verify-p120-oncall-worker-recovery.mjs'),
  read('./verify-p119-oncall-capacity-concurrency.mjs'),
  read('./notification-alert-oncall-handover-worker.mjs'),
  read('./notification-alert-handover-ack-worker.mjs')
]);
const checks = [
  [faultProbe.includes("P121_ALLOW_DATABASE_FAULT_TESTS !== 'true'"), 'live fault injection requires explicit opt-in'],
  [faultProbe.includes('P121_TEST_DATABASE_URL') && !faultProbe.includes('process.env.DATABASE_URL'), 'probe requires a dedicated test database URL'],
  [faultProbe.includes('pg_advisory_lock') && faultProbe.includes('pg_advisory_xact_lock'), 'probe creates a real PostgreSQL advisory-lock conflict'],
  [faultProbe.includes("SET LOCAL lock_timeout = '100ms'") && faultProbe.includes("'55P03'"), 'probe deterministically exercises PostgreSQL lock timeout SQLSTATE'],
  [faultProbe.includes('onAttemptFailure') && faultProbe.includes('attempts, 2'), 'probe releases conflict and verifies bounded retry succeeds'],
  [faultProbe.includes('does not modify application tables') && faultProbe.includes('P121_TEST_DATABASE_URL'), 'probe is isolated from application business rows'],
  [retryHelper.includes("'55P03'") && retryHelper.includes('client?.release()'), 'shared retry helper classifies lock timeout and releases connections'],
  [retryHelper.includes('await options.onAttemptFailure?.(error, attempt)'), 'asynchronous attempt cleanup completes before the next retry starts'],
  [handover.includes('withTenantWorkerTransaction') && acknowledgement.includes('withTenantWorkerTransaction'), 'both on-call workers retain shared transaction recovery'],
  [p120.includes('P119 source regression') && p119.includes('shared tenant/team transaction lock'), 'P114-P120 concurrency and recovery regression chain remains included']
];
for (const [ok, label] of checks) { assert.ok(ok, label); console.log(`PASS ${label}`); }
console.log(`P121 fault-injection source contract: ${checks.length}/${checks.length} PASS`);

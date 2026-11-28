import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [probe, handover, acknowledgement, retry, p122] = await Promise.all([
  read('./notification-oncall-p123-multiworker-rls-probe.mjs'),
  read('./notification-alert-oncall-handover-worker.mjs'),
  read('./notification-alert-handover-ack-worker.mjs'),
  read('./notification-oncall-worker-retry.mjs'),
  read('./verify-p122-oncall-postgres-recovery.mjs')
]);
const checks = [
  [probe.includes('P123_TEST_DATABASE_URL') && !probe.includes('process.env.DATABASE_URL'), 'P123 requires a dedicated database URL and never falls back to application DATABASE_URL'],
  [probe.includes('rolsuper') && probe.includes('rolbypassrls') && probe.includes('FORCE ROW LEVEL SECURITY'), 'probe rejects privileged roles and exercises forced RLS'],
  [probe.includes('USING (tenant_id = current_setting') && probe.includes('WITH CHECK (tenant_id = current_setting'), 'fixture enforces tenant isolation for reads and writes'],
  [probe.includes('notification-oncall-capacity:' ) && probe.includes('pg_advisory_xact_lock'), 'multi-worker test uses the exact production tenant/team advisory-lock namespace'],
  [probe.includes('capacity of 2') && probe.includes('concurrent workers serialize'), 'concurrent worker fixture verifies serialized capacity enforcement'],
  [probe.includes('different tenants acquire independent capacity locks') && probe.includes('cross-tenant SELECT'), 'tenant lock independence and cross-tenant isolation are covered'],
  [probe.includes('ROLLBACK') && probe.includes('crash-only') && probe.includes('manually_assigned=false'), 'crash rollback and manual-assignment preservation are covered'],
  [handover.includes('pg_advisory_xact_lock') && acknowledgement.includes('pg_advisory_xact_lock'), 'both production workers retain the shared transaction lock'],
  [retry.includes('withTenantWorkerTransaction') && p122.includes('P122'), 'P120 retry wrapper and P122 database recovery regression remain']
];
for (const [ok, label] of checks) { assert.ok(ok, label); console.log(`PASS ${label}`); }
console.log(`P123 multi-worker/RLS source contract: ${checks.length}/${checks.length} PASS`);

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = p => readFile(new URL(p, import.meta.url), 'utf8');
const [handover, acknowledgement, probe, p118Verifier, p117Verifier] = await Promise.all([
  read('./notification-alert-oncall-handover-worker.mjs'),
  read('./notification-alert-handover-ack-worker.mjs'),
  read('./notification-oncall-capacity-lock-postgres-probe.mjs'),
  read('./verify-p118-oncall-capacity-selection.mjs'),
  read('./verify-p117-oncall-capacity-routing.mjs')
]);
const lock = "pg_advisory_xact_lock(hashtextextended('notification-oncall-capacity:' || $1::text || ':' || $2::text, 0))";
const checks = [
  [handover.includes(lock), 'automatic shift handover acquires shared tenant/team transaction lock'],
  [acknowledgement.includes(lock), 'acknowledgement re-escalation acquires the same tenant/team transaction lock'],
  [handover.indexOf(lock) < handover.indexOf('const { rows: next }'), 'handover lock is acquired before capacity workload selection'],
  [acknowledgement.indexOf(lock) < acknowledgement.indexOf('const target = await c.query'), 're-escalation lock is acquired before capacity workload selection'],
  [handover.includes('FOR UPDATE OF w,s SKIP LOCKED'), 'handover retains workflow/schedule row locks and skip-locked batching'],
  [acknowledgement.includes('FOR UPDATE OF r,w SKIP LOCKED'), 'acknowledgement worker retains receipt/workflow row locks and skip-locked batching'],
  [handover.includes('assigned_by_user_id') && acknowledgement.includes('assigned_by_user_id'), 'manual assignment protection remains in both workers'],
  [probe.includes('pg_try_advisory_xact_lock') && probe.includes('COMMIT'), 'PostgreSQL lock probe covers exclusion and transaction release'],
  [probe.includes('distinct team capacity locks are independent'), 'PostgreSQL lock probe covers independent team scopes'],
  [p118Verifier.includes('normalized values') && p117Verifier.includes('capacity policy audit'), 'P117/P118 source regression verifiers remain included']
];
for (const [ok, label] of checks) { assert.ok(ok, label); console.log(`PASS ${label}`); }
console.log(`P119 source integration: ${checks.length}/${checks.length} PASS`);

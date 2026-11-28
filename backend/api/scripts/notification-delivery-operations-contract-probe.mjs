import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const worker = await readFile(new URL('./notification-outbox-worker.mjs', import.meta.url), 'utf8');
const migration = await readFile(new URL('../../../database/migrations/202611260084-gr07-notification-delivery-operations.sql', import.meta.url), 'utf8');
const checks = [
  ['worker claims with SKIP LOCKED', worker.includes('FOR UPDATE SKIP LOCKED')],
  ['provider request uses stable outbox idempotency key', worker.includes("'idempotency-key': row.id")],
  ['bounded exponential retry remains', worker.includes('power(2,LEAST(attempts,10))')],
  ['maximum attempts enter dead letter', worker.includes("row.attempts + 1 >= row.max_attempts") && worker.includes("failureClass === 'permanent'")],
  ['expired exhausted leases enter dead letter', worker.includes("status='dead_letter'") && worker.includes('MAX_ATTEMPTS_EXCEEDED')],
  ['claim events are recorded', worker.includes("'claimed'")],
  ['success events are recorded', worker.includes("updateDeliveryOutcome(row, 'sent')")],
  ['failure and dead-letter events are recorded', worker.includes("'dead_letter' : 'failed'")],
  ['delivery history has stable attempt uniqueness', migration.includes('UNIQUE(outbox_id, attempt_number, event_type)')],
  ['delivery history is append-only', migration.includes('BEFORE UPDATE OR DELETE')],
  ['tenant RLS is forced', migration.includes('FORCE ROW LEVEL SECURITY')],
  ['dead-letter status is constrained', migration.includes("'dead_letter'")]
];
for (const [name, ok] of checks) { assert.equal(ok, true, name); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); }
console.log(`Notification delivery operations: ${checks.length}/${checks.length} PASS`);

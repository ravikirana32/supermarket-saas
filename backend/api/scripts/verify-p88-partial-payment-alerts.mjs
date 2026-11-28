import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const worker = readFileSync(new URL('./pos-partial-payment-expiry-alert-worker.ts', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../../../database/migrations/202611260075-gr07-partial-payment-expiry-alerts.sql', import.meta.url), 'utf8');
const checks = [
  ['worker is tenant-scoped', /withTenantTransaction\(tenant\.id/.test(worker) && /c\.tenant_id=:tenantId/.test(worker)],
  ['worker processes only open, unalerted recovery cases', /c\.status='open' AND c\.alert_queued_at IS NULL/.test(worker)],
  ['worker uses bounded polling and batch size', /POS_PARTIAL_PAYMENT_ALERT_POLL_MS/.test(worker) && /POS_PARTIAL_PAYMENT_ALERT_BATCH_SIZE/.test(worker)],
  ['worker uses SKIP LOCKED for concurrent safety', /FOR UPDATE OF c SKIP LOCKED/.test(worker)],
  ['customer mapping is tenant-scoped and active', /customer\.tenant_id=b\.tenant_id AND customer\.status='active'/.test(worker)],
  ['only active identity users with a contact are notified', /u\.status='active'/.test(worker) && /NULLIF\(btrim\(u\.email\)/.test(worker)],
  ['notification idempotency key is deterministic', /pos-partial-payment-expired:'\|\|id::text/.test(worker)],
  ['outbox insertion is idempotent', /ON CONFLICT\(idempotency_key\).*DO NOTHING/s.test(worker)],
  ['alert payload does not claim payment success', /payment_recovery_required/.test(worker) && !/payment_confirmed/.test(worker)],
  ['alert timestamp and partial index migration exist', /alert_queued_at/.test(migration) && /pending_payment_recovery_alert_pending_idx/.test(migration)],
];
for (const [name, ok] of checks) { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); assert.ok(ok, name); }
console.log(`P88 partial-payment alert contract: ${checks.length}/${checks.length} PASS`);

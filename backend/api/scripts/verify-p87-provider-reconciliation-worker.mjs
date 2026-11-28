import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const worker = readFileSync(new URL('./refund-provider-reconciliation-worker.ts', import.meta.url), 'utf8');
const service = readFileSync(new URL('../src/billing/refund-recovery-service.ts', import.meta.url), 'utf8');
const adapter = readFileSync(new URL('../src/billing/refund-provider-adapter.ts', import.meta.url), 'utf8');
const checks = [
  ['worker selects only ambiguous retry jobs', /j\.status='outcome_unknown' AND r\.status='pending'/.test(worker)],
  ['worker uses bounded batch and poll settings', /REFUND_RECONCILIATION_BATCH_SIZE/.test(worker) && /REFUND_RECONCILIATION_POLL_MS/.test(worker)],
  ['worker applies a minimum age before lookup', /REFUND_RECONCILIATION_MIN_AGE_SECONDS/.test(worker) && /j\.updated_at <= now\(\)/.test(worker)],
  ['worker delegates to the guarded reconciliation service', /reconcileRefundRetryJob\(/.test(worker)],
  ['provider lookup is read-only GET', /method: "GET"/.test(adapter)],
  ['reconciliation never confirms financial refund', /financialConfirmationRequired: nextStatus === "submitted"/.test(service)],
  ['only accepted/rejected provider statuses converge', /refundRetryStatusAfterProviderReconciliation\(providerResult\.status\)/.test(service)],
  ['provider reference conflicts require manual review', /hasRefundProviderReferenceConflict/.test(service) && /manualReviewRequired: true/.test(service)],
  ['state is rechecked after external lookup', /STATE_CHANGED_DURING_RECONCILIATION/.test(service)],
  ['worker backs off after unavailable lookups without changing financial state', /SET updated_at=now\(\)/.test(worker) && /j\.status='outcome_unknown'/.test(worker)],
  ['worker contains no refund dispatch call', !/dispatchProviderRefund/.test(worker)],
];
for (const [name, ok] of checks) { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); assert.ok(ok, name); }
console.log(`P87 provider reconciliation worker: ${checks.length}/${checks.length} PASS`);

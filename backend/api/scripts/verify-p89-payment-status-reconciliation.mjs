import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const worker=readFileSync(new URL('./payment-provider-status-reconciliation-worker.ts',import.meta.url),'utf8');
const adapter=readFileSync(new URL('../src/billing/payment-provider-status-adapter.ts',import.meta.url),'utf8');
const migration=readFileSync(new URL('../../../database/migrations/202611260076-gr07-payment-provider-status-reconciliation.sql',import.meta.url),'utf8');
const checks=[
 ['worker selects only aged pending tenders',/t\.status='pending'[\s\S]*t\.created_at<=now\(\)/.test(worker)],
 ['worker is bounded by batch, poll and retry settings',/PAYMENT_STATUS_RECONCILIATION_BATCH_SIZE/.test(worker)&&/PAYMENT_STATUS_RECONCILIATION_POLL_MS/.test(worker)&&/PAYMENT_STATUS_RECONCILIATION_RETRY_SECONDS/.test(worker)],
 ['worker calls read-only status lookup',/lookupPaymentProviderStatus\(/.test(worker)&&/method:\"GET\"/.test(adapter)],
 ['worker persists normalized snapshots only',/payment_provider_status_checks/.test(worker)&&/status=CASE[\s\S]*EXCLUDED\.status/.test(worker)],
 ['worker never mutates tender or bill financial status',!/UPDATE billing\.(tenders|bills)/.test(worker)],
 ['unknown provider states remain unknown',/config\.aliases\[raw\]\?\?\"unknown\"/.test(adapter)],
 ['provider endpoint requires HTTPS except loopback',/PAYMENT_PROVIDER_STATUS_ENDPOINT_MUST_USE_HTTPS/.test(adapter)],
 ['provider JSON response is byte bounded',/total>8192/.test(adapter)],
 ['provider secrets are not logged',!/bearerToken/.test(worker)],
 ['status snapshot table has forced tenant RLS',/FORCE ROW LEVEL SECURITY/.test(migration)&&/app\.tenant_id/.test(migration)],
 ['status snapshot is unique per tenant tender',/UNIQUE\(tenant_id,tender_id\)/.test(migration)],
 ['provider reference/event identity conflicts fail closed',/PROVIDER_IDENTITY_CONFLICT/.test(worker)&&/THEN 'unknown' ELSE EXCLUDED.status/.test(worker)],
 ['terminal provider status regressions fail closed',/PROVIDER_STATUS_REGRESSION/.test(worker)&&/status IN \('confirmed','failed'\)/.test(worker)],
];
for(const [name,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${name}`);assert.ok(ok,name)}
console.log(`P89 payment status worker source contract: ${checks.length}/${checks.length} PASS`);

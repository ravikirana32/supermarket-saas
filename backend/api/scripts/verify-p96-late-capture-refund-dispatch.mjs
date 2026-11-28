import {readFileSync} from 'node:fs';import {resolve} from 'node:path';
const read=p=>readFileSync(resolve(import.meta.dirname,p),'utf8');
const migration=read('../../../database/migrations/202611260080-gr07-late-capture-refund-dispatch.sql');
const worker=read('./late-capture-refund-dispatch-worker.ts');
const service=read('../src/billing/service.ts');
const checks=[
 ['dispatch rows unique per obligation',/UNIQUE\(tenant_id,obligation_id\)/.test(migration)],
 ['dispatch attempts bounded',/dispatch_attempts BETWEEN 0 AND 10/.test(migration)],
 ['dispatch and events forced RLS',/FORCE ROW LEVEL SECURITY/.test(migration)],
 ['dispatch event history append-only',/late_capture_refund_dispatch_events_append_only/.test(migration)],
 ['worker uses existing provider adapter',/dispatchProviderRefund/.test(worker)],
 ['worker uses deterministic idempotency key',/late-capture-refund:'\|\|o\.id::text/.test(worker)],
 ['unconfigured providers remain queued',/if\(!providerCodes\.length\)return;/.test(worker)&&/d\.provider_code IN \(:providerCodes\)/.test(worker)],
 ['unknown outcomes are not automatically resent',/status='outcome_unknown'/.test(worker)&&/d\.status='pending' AND d\.dispatch_attempts=0/.test(worker)],
 ['provider accepted is only submitted',/lateCaptureDispatchState\(result\.outcome\)/.test(worker)],
 ['operator list exposes dispatch state',/refundDispatchStatus/.test(service)],
 ['worker does not mutate bill/tender/stock/finance',!/UPDATE billing\.(bills|tenders)|INSERT INTO finance\.|applyStockIssue/.test(worker)]
];for(const [n,ok] of checks)if(!ok)throw new Error(`FAIL ${n}`);console.log(`P96 source verification: ${checks.length}/${checks.length} PASS`);

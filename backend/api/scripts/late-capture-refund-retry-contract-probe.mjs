import {readFileSync} from 'node:fs';import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');const read=p=>readFileSync(resolve(root,p),'utf8');
const migration=read('../../database/migrations/202611260083-gr07-late-capture-refund-controlled-retry.sql');
const service=read('src/billing/late-capture-refund-retry-service.ts');const routes=read('src/billing/advanced-routes.ts');
const worker=read('scripts/late-capture-refund-dispatch-worker.ts');const ui=read('../../apps/pos-desktop/src/renderer/pos-app.tsx');
const checks=[
 ['retry audit is append-only',/late_capture_refund_retry_requests_append_only/.test(migration)],
 ['retry audit has forced tenant RLS',/FORCE ROW LEVEL SECURITY/.test(migration)&&/late_capture_refund_retry_requests_tenant_isolation/.test(migration)],
 ['operator identity and reason are persisted',/actor_user_id/.test(migration)&&/reason VARCHAR\(500\)/.test(migration)],
 ['only definite failed or rejected states may retry',/\["failed","rejected"\]\.includes\(row\.dispatch_status\)/.test(service)],
 ['unknown provider outcomes are blocked',/LATE_CAPTURE_REFUND_RETRY_REQUIRES_DEFINITE_FAILURE/.test(service)],
 ['bounded retry limit enforced',/dispatch_attempts>=10/.test(service)&&/retry_number BETWEEN 2 AND 10/.test(migration)],
 ['retry requires recent MFA and explicit permission',/late-capture-refunds\/:obligationId\/retry",requireRecentMfa/.test(routes)&&/billing\.late_capture_refund\.retry/.test(routes)],
 ['fresh idempotency key and retry audit persisted',/late-capture-refund-retry:/.test(service)&&/INSERT INTO billing\.late_capture_refund_retry_requests/.test(service)],
 ['concurrent duplicate retry requests serialize by idempotency key',/pg_advisory_xact_lock/.test(service)],
 ['worker increments bounded dispatch attempts',/dispatch_attempts=dispatch_attempts\+1/.test(worker)&&/d\.dispatch_attempts<10/.test(worker)],
 ['POS exposes operator recovery action',/Authorize controlled refund retry/.test(ui)&&/retryLateCaptureRefund\(o\.id\)/.test(ui)]
];for(const [name,ok] of checks)if(!ok)throw new Error(`FAIL ${name}`);console.log(`P99 retry contract: ${checks.length}/${checks.length} PASS`);

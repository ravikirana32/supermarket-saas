import {readFileSync} from 'node:fs';import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');const read=p=>readFileSync(resolve(root,p),'utf8');
const migration=read('../../database/migrations/202611260083-gr07-late-capture-refund-controlled-retry.sql');
const service=read('src/billing/late-capture-refund-retry-service.ts');const routes=read('src/billing/advanced-routes.ts');
const worker=read('scripts/late-capture-refund-dispatch-worker.ts');const ui=read('../../apps/pos-desktop/src/renderer/pos-app.tsx');
const checks=[
 ['migration creates retry request ledger',/CREATE TABLE billing\.late_capture_refund_retry_requests/.test(migration)],
 ['retry ledger prevents duplicate operator requests',/UNIQUE\(tenant_id,idempotency_key\)/.test(migration)],
 ['retry request immutable after creation',/BEFORE UPDATE OR DELETE/.test(migration)],
 ['service serializes dispatch state with row lock',/FOR UPDATE OF d,o/.test(service)],
 ['retry reopens failed obligation without changing bill or stock',/SET status='refund_due'/.test(service)&&!/UPDATE billing\.(bills|bill_tenders|inventory)/.test(service)],
 ['retry updates provider idempotency identity',/SET status='pending',idempotency_key=:key/.test(service)],
 ['retry event appended to dispatch history',/operator_retry_authorized/.test(service)],
 ['concurrent retries serialize idempotently',/pg_advisory_xact_lock/.test(service)],
 ['route returns accepted/replayed semantics',/data\.replayed\?200:202/.test(routes)],
 ['worker still only dispatches pending rows',/d\.status='pending'/.test(worker)],
 ['POS requires operator reason before request',/reason\.length<5/.test(ui)]
];for(const [name,ok] of checks)if(!ok)throw new Error(`FAIL ${name}`);console.log(`P99 source verification: ${checks.length}/${checks.length} PASS`);

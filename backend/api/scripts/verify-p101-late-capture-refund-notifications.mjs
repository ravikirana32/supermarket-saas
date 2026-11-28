import {readFileSync} from 'node:fs';import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');const read=p=>readFileSync(resolve(root,p),'utf8');
const retry=read('src/billing/late-capture-refund-retry-service.ts');const callback=read('src/billing/late-capture-refund-callback-service.ts');
const contract=read('src/billing/late-capture-refund-notification-contract.ts');const mobile=read('../../apps/customer-mobile/App.tsx');
const checks=[
 ['retry notification is inserted transactionally in retry service',/INSERT INTO identity\.notification_outbox/.test(retry)&&/transaction:tx/.test(retry)],
 ['retry notification is emitted only for customer identity with a delivery destination',/JOIN commerce\.customers c/.test(retry)&&/u\.status='active'/.test(retry)&&/NULLIF\(btrim\(u\.email\)/.test(retry)],
 ['retry notification carries attempt number and recovery guidance',/attemptNumber',:attempt/.test(retry)&&/guidance',:guidance/.test(retry)],
 ['retry notification uses deterministic attempt-scoped idempotency',/lateCaptureRefundNotificationKey\(obligationId,"retry_queued",retryNumber\)/.test(retry)],
 ['notification insert is conflict-safe',/ON CONFLICT\(idempotency_key\).*DO NOTHING/.test(retry)],
 ['callback notification uses attempt-scoped idempotency',/lateCaptureRefundNotificationKey\(r\.obligation_id,outcome/.test(callback)],
 ['callback includes delivery guidance and attempt number',/guidance',:guidance/.test(callback)&&/attemptNumber',:attempt/.test(callback)],
 ['confirmed and failed callback notifications remain in callback transaction',/INSERT INTO identity\.notification_outbox/.test(callback)&&/transaction:tx/.test(callback)],
 ['notification contract bounds attempt number',/attempt > 10/.test(contract)&&/attempt < 1/.test(contract)],
 ['notification contract differentiates terminal and retry events',/retry_queued.*confirmed.*failed/.test(contract)],
 ['customer UI explains late-capture recovery status',/merchant is reviewing the next refund recovery step/.test(mobile)&&/payment provider confirmed your refund/.test(mobile)],
 ['customer UI labels operator retry activity clearly',/Refund retry queued/.test(mobile)]
];for(const [name,ok] of checks)if(!ok)throw new Error(`FAIL ${name}`);console.log(`P101 source verification: ${checks.length}/${checks.length} PASS`);

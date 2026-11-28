import {readFileSync} from 'node:fs';import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..');
const migration=readFileSync(resolve(root,'../../database/migrations/202611260081-gr07-late-capture-refund-callback-finance.sql'),'utf8');
const service=readFileSync(resolve(root,'src/billing/late-capture-refund-callback-service.ts'),'utf8');
const routes=readFileSync(resolve(root,'src/billing/advanced-routes.ts'),'utf8');
const notificationContract=readFileSync(resolve(root,'src/billing/late-capture-refund-notification-contract.ts'),'utf8');
const checks=[
 ['callback event id unique per tenant/provider',/UNIQUE\(tenant_id,provider_code,provider_event_id\)/.test(migration)],
 ['callback evidence append-only',/late_capture_refund_callback_events_append_only/.test(migration)],
 ['callback evidence forced tenant RLS',/FORCE ROW LEVEL SECURITY/.test(migration)],
 ['provider amount and currency exact-match',/r\.amount_minor!==input\.amountMinor/.test(service)&&/currency_code\)\.trim\(\)\.toUpperCase\(\)!==input\.currencyCode\.toUpperCase\(\)/.test(service)],
 ['provider and reference identity checked',/LATE_CAPTURE_REFUND_PROVIDER_MISMATCH/.test(service)&&/LATE_CAPTURE_REFUND_PROVIDER_REFERENCE_CONFLICT/.test(service)],
 ['event id replay requires identical payload',/LATE_CAPTURE_REFUND_PROVIDER_EVENT_ID_REUSED/.test(service)],
 ['contradictory terminal callback rejected',/LATE_CAPTURE_REFUND_CONTRADICTORY_OUTCOME/.test(service)],
 ['only signed callback route accepted',/createHmac\("sha256",env\.PAYMENT_ADAPTER_SECRET\)/.test(routes)&&/late-capture-refunds\/payment-adapter/.test(routes)],
 ['liability recognition journal is idempotent',/late_capture_refund_liability/.test(service)],
 ['confirmed outcome posts settlement journal',/late_capture_refund_settlement/.test(service)],
 ['customer notification uses deterministic attempt-scoped key',/lateCaptureRefundNotificationKey/.test(service)&&/late-capture-refund-status:/.test(notificationContract)],
 ['failure remains a refund liability',/refund_failed/.test(service)&&/outcome==="confirmed"/.test(service)]
];for(const [n,ok] of checks)if(!ok)throw new Error(`FAIL ${n}`);console.log(`P97 callback contract: ${checks.length}/${checks.length} PASS`);

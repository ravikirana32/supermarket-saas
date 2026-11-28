import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../../../',import.meta.url);
const paths={migration:'database/migrations/202611260086-gr07-notification-provider-delivery-reconciliation.sql',contract:'backend/api/src/notifications/delivery-webhook-contract.ts',route:'backend/api/src/notifications/email-webhook.ts',test:'backend/api/src/notifications/delivery-webhook-contract.test.ts',tracker:'docs/roadmap/PHASE-TRACKER.md',detail:'docs/phase-details/P104-GR7-NOTIFICATION-PROVIDER-DELIVERY-RECONCILIATION.md'};
const s={};for(const [k,p] of Object.entries(paths))s[k]=await readFile(new URL(p,root),'utf8');
const checks=[
 s.migration.includes('provider_delivery_status')&&s.migration.includes('permanently_failed'),
 s.migration.includes('notification_provider_events_immutable')&&s.migration.includes('BEFORE UPDATE OR DELETE'),
 s.migration.includes('ENABLE ROW LEVEL SECURITY')&&s.migration.includes('FORCE ROW LEVEL SECURITY'),
 s.migration.includes("CHECK (resolution IN ('applied','stale','conflict'))"),
 s.contract.includes('providerCode')&&s.contract.includes('createHmac')&&s.contract.includes('timingSafeEqual'),
 s.contract.includes('notificationDeliveryTransition')&&s.contract.includes("return \"conflict\""),
 s.route.includes('WEBHOOK_PROVIDER_MISMATCH')&&s.route.includes('WEBHOOK_TIMESTAMP_EXPIRED'),
 s.route.includes('NOTIFICATION_PROVIDER_MESSAGE_MISMATCH')&&s.route.includes('provider_delivery_status'),
 s.route.includes('WEBHOOK_DELIVERY_OUTCOME_CONFLICT')&&s.route.includes('resolution'),
 s.route.includes('x-email-webhook-signature')&&s.route.includes('x-sms-webhook-signature'),
 s.test.includes('provider identity')&&s.test.includes('notificationDeliveryTransition(\"delivered\", \"bounced\")'),
 s.tracker.includes('P104 — Notification provider delivery confirmation & reconciliation')&&s.detail.includes('provider_delivery_status')
];
checks.forEach((ok,i)=>{console.log(`${ok?'PASS':'FAIL'} P104 assertion ${i+1}`);assert.ok(ok,`P104 assertion ${i+1}`)});
console.log(`P104 source verification: ${checks.length}/${checks.length} PASS`);

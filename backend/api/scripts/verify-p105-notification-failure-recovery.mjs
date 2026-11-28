import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const root=new URL('../../../',import.meta.url);
const paths={migration:'database/migrations/202611260087-gr07-notification-failure-recovery-fallback.sql',worker:'backend/api/scripts/notification-outbox-worker.mjs',policy:'backend/api/src/notifications/delivery-failure-policy.mjs',webhook:'backend/api/src/notifications/email-webhook.ts',platform:'backend/api/src/platform/routes.ts',ui:'apps/superadmin/src/main.tsx',tracker:'docs/roadmap/PHASE-TRACKER.md',detail:'docs/phase-details/P105-GR7-NOTIFICATION-FAILURE-RECOVERY-FALLBACK.md'};
const s={};for(const [k,p] of Object.entries(paths))s[k]=await readFile(new URL(p,root),'utf8');
const checks=[
 s.migration.includes('fallback_verified_at')&&s.migration.includes('fallback_dispatched_at'),
 s.migration.includes('CHECK (event_type IN')&&s.migration.includes("'fallback_queued'"),
 s.migration.includes('ON DELETE RESTRICT')&&s.migration.includes('fallback_outbox_fk'),
 s.policy.includes("return 'transient'")&&s.policy.includes("return 'permanent'"),
 s.policy.includes("providerStatus")&&s.policy.includes("complained"),
 s.worker.includes('classifyNotificationFailure')&&!s.worker.includes('createVerifiedFallback'),
 s.worker.includes("COALESCE(provider_delivery_status,'pending')='pending'")&&s.worker.includes("COALESCE(delivery_failure_class,'transient')<>'permanent'"),
 s.webhook.includes('notification-fallback:')&&s.webhook.includes('fallback_queued'),
 s.webhook.includes('fallbackQueued')&&s.webhook.includes('VERIFIED_CHANNEL_FALLBACK'),
 s.platform.includes('NOTIFICATION_PROVIDER_OUTCOME_NOT_RETRYABLE'),
 s.platform.includes('delivery_failure_class')&&s.platform.includes('fallback_outbox_id'),
 s.ui.includes('Failure class')&&s.ui.includes('verified / ready'),
 s.tracker.includes('P105 — Notification delivery failure recovery & channel fallback')&&s.detail.includes('fallback_verified_at')
];
checks.forEach((ok,i)=>{console.log(`${ok?'PASS':'FAIL'} P105 assertion ${i+1}`);assert.ok(ok,`P105 assertion ${i+1}`)});
console.log(`P105 source verification: ${checks.length}/${checks.length} PASS`);

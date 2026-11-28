import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../../../',import.meta.url);
const files={migration:'database/migrations/202611260085-gr07-notification-dead-letter-operator-recovery.sql',routes:'backend/api/src/platform/routes.ts',ui:'apps/superadmin/src/main.tsx',tracker:'docs/roadmap/PHASE-TRACKER.md'};
const source={};for(const [k,p] of Object.entries(files))source[k]=await readFile(new URL(p,root),'utf8');
const checks=[
 source.migration.includes('notification_delivery_recovery_events'),
 source.migration.includes('UNIQUE(outbox_id,recovery_number)'),
 source.migration.includes('BEFORE UPDATE OR DELETE'),
 source.migration.includes('notification_delivery_recovery_tenant_policy'),
 source.routes.includes('requireRecentMfa'),
 source.routes.includes('platform.notifications.delivery.recover'),
 source.routes.includes('FOR UPDATE'),
 source.routes.includes('NOTIFICATION_RECOVERY_LIMIT_REACHED'),
 source.routes.includes('platform.notification.delivery.requeued'),
 source.ui.includes('Review &amp; requeue'),
 source.ui.includes('notificationRecoveryReason'),
 source.tracker.includes('P103 — Notification dead-letter recovery')
];
checks.forEach((ok,i)=>{console.log(`${ok?'PASS':'FAIL'} P103 assertion ${i+1}`);assert.ok(ok,`P103 assertion ${i+1}`)});
console.log(`P103 source verification: ${checks.length}/${checks.length} PASS`);

import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const [routes,platform,worker,migration,mobile,admin]=await Promise.all([
 read('../src/commerce/customer-routes.ts'),read('../src/platform/routes.ts'),read('./notification-delivery-reconciliation-worker.mjs'),
 read('../../../database/migrations/202611260089-gr07-notification-lifecycle-reconciliation.sql'),
 read('../../../apps/customer-mobile/App.tsx'),read('../../../apps/superadmin/src/main.tsx')]);
const checks=[
 ['customer lifecycle endpoint',routes.includes('/commerce/customer/notification-activity')],
 ['customer scope derives tenant and user',routes.includes('req.tenant!.tenantId,userId:req.auth!.userId')],
 ['customer response excludes destinations',!routes.slice(routes.indexOf('/commerce/customer/notification-activity')).includes('destination:row.destination')],
 ['customer timeline distinguishes primary and fallback channel',routes.includes("?'fallback':'primary'")&&mobile.includes('e.role??\'primary\'')],
 ['parent fallback join is tenant scoped',platform.includes('child.id=parent.fallback_outbox_id AND child.tenant_id=parent.tenant_id')],
 ['operator trace includes lifecycle status',platform.includes('AS lifecycle_status')],
 ['unknown outcomes are marked idempotently',worker.includes('provider_outcome_unknown_at IS NULL')],
 ['unknown marker excludes any existing provider callback evidence',worker.includes('NOT EXISTS (SELECT 1 FROM identity.notification_provider_events')],
 ['customer activity uses attempt occurrence timestamps',routes.includes('row.occurred_at??row.provider_delivery_status_at')],
 ['customer activity uses tenant transaction for forced RLS',routes.includes('withTenantTransaction(req.tenant!.tenantId')],
 ['unknown outcomes do not trigger resend',worker.includes("SET provider_outcome_unknown_at=now()")&&!worker.includes("SET status='pending'")],
 ['reconciliation uses bounded batch',worker.includes('NOTIFICATION_RECONCILIATION_BATCH_SIZE')],
 ['migration has partial index',migration.includes('notification_outbox_unknown_provider_outcome_idx')],
 ['migration extends immutable attempt event vocabulary',migration.includes("'outcome_unknown'")],
 ['mobile loads notification activity',mobile.includes("req('/commerce/customer/notification-activity')")],
 ['mobile renders customer notification activity',mobile.includes('Notification activity')],
 ['superadmin renders parent fallback trace',admin.includes('Parent / fallback delivery lifecycles')],
 ['customer-safe status contract wired',routes.includes('customerSafeNotificationStatus')]
];
for(const [name,ok] of checks){assert.ok(ok,name);console.log(`PASS ${name}`)}
console.log(`P107 source integration: ${checks.length}/${checks.length} PASS`);

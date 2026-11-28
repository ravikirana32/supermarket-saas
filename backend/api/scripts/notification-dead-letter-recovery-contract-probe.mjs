import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const migration=await readFile(new URL('../../../database/migrations/202611260085-gr07-notification-dead-letter-operator-recovery.sql',import.meta.url),'utf8');
const routes=await readFile(new URL('../src/platform/routes.ts',import.meta.url),'utf8');
const ui=await readFile(new URL('../../../apps/superadmin/src/main.tsx',import.meta.url),'utf8');
const checks=[
 ['recovery permission is explicit',migration.includes("platform.notifications.delivery.recover")],
 ['operator recovery count is bounded',migration.includes('operator_requeue_count BETWEEN 0 AND 3')],
 ['recovery events retain actor and reason',migration.includes('actor_user_id UUID NOT NULL')&&migration.includes('reason TEXT NOT NULL')],
 ['recovery history is append-only',migration.includes('notification_delivery_recovery_immutable')],
 ['recovery history forces tenant RLS',migration.includes('FORCE ROW LEVEL SECURITY')],
 ['endpoint requires recent MFA',routes.includes("/platform/notifications/delivery/:outboxId/recover', requireRecentMfa")],
 ['endpoint checks dead-letter state',routes.includes("row.status!=='dead_letter'")],
 ['endpoint uses bounded recovery attempts',routes.includes('Math.min(20,Math.max(Number(row.max_attempts),Number(row.attempts))+3)')],
 ['same outbox ID is requeued',routes.includes("SET status='pending',max_attempts=:nextMax")],
 ['Superadmin exposes reviewed requeue action',ui.includes('Review &amp; requeue')],
 ['Superadmin requires an operator reason',ui.includes('notificationRecoveryReason.trim().length<8')]
];
for(const [label,ok] of checks){console.log(`${ok?'PASS':'FAIL'} ${label}`);assert.ok(ok,label)}
console.log(`P103 recovery contract: ${checks.length}/${checks.length} PASS`);

import assert from 'node:assert/strict';import{readFileSync}from'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const route=read('../src/platform/routes.ts'),migration=read('../../../database/migrations/202611260092-gr07-notification-alert-routing-ownership.sql'),ui=read('../../../apps/superadmin/src/main.tsx'),worker=read('./notification-alert-escalation-worker.mjs'),contract=read('../src/notifications/notification-alert-routing-contract.ts');
const checks=[
 ['routing rules table is tenant scoped',migration.includes('notification_alert_routing_rules')&&migration.includes('FORCE ROW LEVEL SECURITY')],
 ['severity constrained to supported levels',migration.includes("severity IN ('warning','critical')")],
 ['routing rules cannot be deleted',migration.includes('notification alert routing rules must be disabled')],
 ['workflow assignment metadata exists',migration.includes('assignment_role_id')&&migration.includes('assigned_by_user_id')],
 ['append-only history includes assignment and handover',migration.includes("'assigned','reassigned','handover'")],
 ['routing policy read endpoint',route.includes('/alerts/routing-policy')&&route.includes('platform.notifications.delivery.read')],
 ['routing policy write requires MFA and permission',route.includes("put('/platform/notifications/alerts/routing-policy', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage')")],
 ['role must hold alert management permission',route.includes("p.code='platform.notifications.delivery.manage'")],
 ['assignment validates active authorized user',route.includes("u.status='active'")&&route.includes('ASSIGNEE_NOT_ACTIVE_OR_AUTHORIZED')],
 ['assignment blocks resolved alert',route.includes('ALERT_ALREADY_RESOLVED')],
 ['assignment and handover events persisted',route.includes("eventType:ev")&&route.includes('previousOwnerUserId')],
 ['alert list exposes assignment metadata',route.includes('w.assignment_role_id,w.assigned_by_user_id,w.assigned_at')],
 ['unassigned and overdue queue filters are tenant scoped',route.includes("queue:z.enum(['all','unassigned','overdue'])")&&route.includes("w.owner_user_id IS NULL")&&route.includes('w.next_escalation_at<=now()')],
 ['escalation worker routes unowned alerts by severity',worker.includes('routing_role_id')&&worker.includes('routed_owner_user_id')&&worker.includes('severity-route:${count}')],
 ['escalation worker does not dispatch notifications',!worker.includes('sendEmail')&&!worker.includes('sendSms')],
 ['Superadmin routing policy editor',ui.includes('Severity-based team routing')&&ui.includes('Save severity routing')],
 ['Superadmin manual assignment and handover action',ui.includes('Assign / hand over')&&ui.includes('/assign')],
 ['Superadmin unassigned and overdue queue filters',ui.includes('Unassigned alerts')&&ui.includes('Overdue alerts')],
 ['contract contains explicit authorization guard',contract.includes('targetHasDeliveryPermission')&&route.includes("u.status='active'")]
];for(const[n,ok]of checks){assert.ok(ok,n);console.log('PASS '+n)}console.log(`P111 source integration: ${checks.length}/${checks.length} PASS`);

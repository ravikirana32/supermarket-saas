import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = p => readFile(new URL(p, import.meta.url), 'utf8');
const [migration,routes,handover,ack,ui,contract] = await Promise.all([
 read('../../../database/migrations/202611260097-gr07-notification-oncall-capacity-routing.sql'),
 read('../src/platform/routes.ts'),read('./notification-alert-oncall-handover-worker.mjs'),read('./notification-alert-handover-ack-worker.mjs'),
 read('../../../apps/superadmin/src/main.tsx'),read('../src/notifications/notification-oncall-capacity-contract.ts')
]);
const checks=[
 [migration.includes('FORCE ROW LEVEL SECURITY') && migration.includes('max_open_alerts BETWEEN 1 AND 100'),'tenant RLS and bounded capacity policy'],
 [migration.includes('BEFORE DELETE') && migration.includes('must be disabled, not deleted'),'policy deletion guard'],
 [routes.includes('/on-call-capacity-policy') && routes.includes('requireRecentMfa') && routes.includes("set_config('app.tenant_id'"),'MFA protected tenant capacity API'],
 [routes.includes('platform.notification.oncall_capacity_policy.updated'),'capacity policy audit'],
 [handover.includes('least_loaded_within_capacity') && handover.includes('open_alerts') && handover.includes('max_open_alerts'),'automatic shift handover capacity selection'],
 [handover.includes('FOR UPDATE OF n,u SKIP LOCKED'),'concurrent candidate lock'],
 [ack.includes('max_open_alerts') && ack.includes('FOR UPDATE OF s,u SKIP LOCKED'),'ack timeout re-escalation capacity selection'],
 [migration.includes("'capacity_blocked'") && ack.includes('capacity_blocked'),'immutable capacity-blocked acknowledgement evidence'],
 [handover.includes('capacity_or_eligibility_unavailable'),'capacity-blocked routing evidence'],
 [ui.includes('Capacity-aware routing policy') && ui.includes('Save team capacity'),'Superadmin capacity policy controls'],
 [ui.includes('Utilization') && ui.includes('At capacity'),'operator capacity health visibility'],
 [contract.includes('selectCapacityAwareOperator') && contract.includes('operatorCapacity'),'deterministic routing contract'],
 [!handover.includes('notification_outbox') && !ack.includes('notification_outbox'),'no customer notification dispatch']
];
for(const [ok,label] of checks) assert.ok(ok,label);
console.log(`P117 source integration: ${checks.length}/${checks.length} PASS`);

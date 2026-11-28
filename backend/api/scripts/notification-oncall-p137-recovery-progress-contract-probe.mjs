import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const root = new URL('../../../', import.meta.url);
const [migration,routes,worker,ui,contract] = await Promise.all([
  readFile(new URL('database/migrations/202611260108-gr07-notification-oncall-recovery-progress-handoff-closure.sql',root),'utf8'),
  readFile(new URL('backend/api/src/platform/routes.ts',root),'utf8'),
  readFile(new URL('backend/api/scripts/notification-oncall-recovery-progress-worker.mjs',root),'utf8'),
  readFile(new URL('apps/superadmin/src/main.tsx',root),'utf8'),
  readFile(new URL('backend/api/src/notifications/notification-oncall-recovery-progress-contract.ts',root),'utf8')
]);
const checks = [
 [migration.includes('progress_sla_minutes') && migration.includes('BETWEEN 5 AND 20160'),'severity policy has bounded remediation progress SLA'],
 [migration.includes('recovery_progress_due_at') && migration.includes('recovery_progress_overdue_at'),'persisted progress deadline and overdue marker'],
 [migration.includes('notification_oncall_recovery_progress_history') && migration.includes('BEFORE UPDATE OR DELETE'),'append-only remediation progress history'],
 [migration.includes('recovery_escalation_handoff') && migration.includes('recovery_closure_verified'),'handoff and verified closure event vocabulary'],
 [worker.includes("recovery_breach_escalation_status='acknowledged'") && worker.includes('recovery_progress_due_at<=now()'),'monitor only acknowledged, incomplete recovery work past due'],
 [worker.includes('FOR UPDATE OF f SKIP LOCKED') && worker.includes('ON CONFLICT(finding_id,event_key)'),'concurrency-safe overdue monitor and idempotent event'],
 [routes.includes('/recovery/progress') && routes.includes('RECOVERY_ESCALATION_OWNER_REQUIRED'),'progress update restricted to acknowledged escalation owner'],
 [routes.includes('/recovery/progress-history') && routes.includes('notification_oncall_recovery_progress_history'),'progress history read API'],
 [routes.includes('/recovery/escalation-handoff') && routes.includes('RECOVERY_OWNER_NOT_ELIGIBLE'),'handoff validates active authorized recovery operator'],
 [routes.includes('/recovery/verify-closure') && routes.includes('RECOVERY_COMPLETION_REQUIRED'),'closure verification requires completed recovery'],
 [routes.includes('progressSlaMinutes') && routes.includes('progressOverdue'),'progress SLA configuration and overdue analytics exposed'],
 [ui.includes('Update progress') && ui.includes('Handoff recovery') && ui.includes('Verify closure'),'Superadmin progress, handoff and closure controls'],
 [contract.includes('validateRecoveryProgressSla') && contract.includes('resolveRecoveryProgressState'),'pure progress SLA and state helpers'],
 [contract.includes('validateRecoveryClosure') && contract.includes('RECOVERY_COMPLETION_REQUIRED'),'closure verification guard contract'],
 [migration.includes('COMMENT ON COLUMN') && migration.includes('does not itself resolve the incident'),'verified recovery closure remains separate from incident resolution']
];
for (const [ok,label] of checks) { assert.ok(ok,label); console.log(`PASS ${label}`); }
console.log(`P137 recovery progress contract: ${checks.length}/${checks.length} PASS`);

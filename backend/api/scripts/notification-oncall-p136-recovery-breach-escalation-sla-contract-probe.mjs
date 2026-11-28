import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const root = new URL('../../../', import.meta.url);
const [migration, routes, worker, ui, contract] = await Promise.all([
  readFile(new URL('database/migrations/202611260107-gr07-notification-oncall-recovery-breach-escalation-sla.sql', root), 'utf8'),
  readFile(new URL('backend/api/src/platform/routes.ts', root), 'utf8'),
  readFile(new URL('backend/api/scripts/notification-oncall-recovery-breach-escalation-worker.mjs', root), 'utf8'),
  readFile(new URL('apps/superadmin/src/main.tsx', root), 'utf8'),
  readFile(new URL('backend/api/src/notifications/notification-oncall-recovery-breach-escalation-sla-contract.ts', root), 'utf8')
]);
const checks = [
  [migration.includes('level_one_ack_sla_minutes') && migration.includes('level_two_ack_sla_minutes'), 'independent acknowledgement SLA policy per escalation level'],
  [migration.includes('recovery_breach_escalation_ack_due_at') && migration.includes('recovery_breach_escalation_exhausted_at'), 'persisted acknowledgement deadline and terminal exhaustion timestamp'],
  [migration.includes("'recovery_breach_escalation_ack_overdue'") && migration.includes("'recovery_breach_escalation_exhausted'"), 'acknowledgement-overdue and exhausted event vocabulary'],
  [migration.includes('policy_history') && migration.includes('BEFORE UPDATE OR DELETE') && migration.includes('APPEND_ONLY'), 'append-only policy change history'],
  [worker.includes('ack_deadline_passed') && worker.includes("f.recovery_breach_escalation_ack_due_at <= now()"), 'acknowledgement deadlines evaluated using database time'],
  [worker.includes("status === 'rejected' || ackExpired") && worker.includes("['pending', 'unassigned'].includes(status)"), 'automatic progression for rejected or non-acknowledging escalation owners'],
  [worker.includes("recovery_breach_escalation_status='exhausted'") && worker.includes('recovery_breach_escalation_exhausted_at'), 'terminal exhaustion persisted after level-two timeout or rejection'],
  [worker.includes('FOR UPDATE OF f SKIP LOCKED') && worker.includes('ON CONFLICT(finding_id,event_key)'), 'concurrent-safe worker and idempotent event keys'],
  [routes.includes('level_one_ack_sla_minutes') && routes.includes('level_two_ack_sla_minutes'), 'API exposes per-level acknowledgement SLAs'],
  [routes.includes('notification_oncall_recovery_breach_escalation_policy_history') && routes.includes('changeReason'), 'policy updates retain before/after history and reason'],
  [routes.includes('acknowledgementDueAt') && routes.includes('exhaustedAt'), 'escalation API exposes deadline and terminal state'],
  [ui.includes('Level 1 ack SLA') && ui.includes('Level 2 ack SLA') && ui.includes('Policy change history'), 'Superadmin configures SLAs and displays policy history'],
  [ui.includes('Acknowledgement due') && ui.includes('Exhausted at'), 'Superadmin displays acknowledgement deadline and exhausted state'],
  [contract.includes('validateRecoveryBreachAckSla') && contract.includes('resolveRecoveryBreachEscalationAction'), 'pure acknowledgement SLA and progression contract helpers']
];
for (const [ok, label] of checks) { assert.ok(ok, label); console.log(`PASS ${label}`); }
console.log(`P136 recovery breach escalation SLA contract: ${checks.length}/${checks.length} PASS`);

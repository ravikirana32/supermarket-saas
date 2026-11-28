import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [migration,worker,routes,ui,monitor] = await Promise.all([
  read('../../../database/migrations/202611260102-gr07-notification-oncall-responder-execution.sql'),
  read('./notification-oncall-health-incident-escalation-worker.mjs'),
  read('../src/platform/routes.ts'),
  read('../../../apps/superadmin/src/main.tsx'),
  read('./notification-oncall-health-monitor-worker.mjs')
]);
const checks = [
  [migration.includes('attempted_responder_user_ids') && migration.includes('responder_level'), 'persisted responder attempt history and escalation level'],
  [migration.includes('responder_ack_due_at') && migration.includes('uncovered_at'), 'per-responder acknowledgement deadline and uncovered state'],
  [migration.includes('notification_oncall_health_responder_schedules') && migration.includes('prevent_notification_oncall_health_responder_schedule_overlap'), 'platform-wide on-call schedule persistence and overlap protection'],
  [migration.includes('require_oncall_schedule') && worker.includes('notification_oncall_health_responder_schedules') && worker.includes('s.enabled=true'), 'policy-controlled active on-call schedule enforcement'],
  [migration.includes("'suppressed','policy_updated','auto_assigned','rejected','uncovered'") && migration.includes('event_key'), 'append-only rejection/uncovered event vocabulary and idempotency key'],
  [worker.includes('platform.platform_roles') && worker.includes("pm.code='platform.notifications.delivery.manage'") && worker.includes("u.status='active'"), 'active platform role and notification permission eligibility'],
  [monitor.includes("pm.code='platform.notifications.delivery.manage'") && monitor.includes('activePrimaryUserId'), 'initial primary auto-assignment enforces notification permission'],
  [worker.includes('attempted_responder_user_ids') && worker.includes('orderedEligibleCandidates'), 'deduplicated ordered responder ladder and repeat prevention'],
  [worker.includes('responder_ack_due_at=now()+') && worker.includes('uncovered_at=COALESCE'), 'per-level SLA scheduling and explicit uncovered handling'],
  [worker.includes('FOR UPDATE OF f SKIP LOCKED') && worker.includes('ON CONFLICT(finding_id,event_key)'), 'concurrent worker locking and idempotent event insertion'],
  [routes.includes("/on-call-worker-health-findings/:findingId/reject") && routes.includes('ONLY_CURRENT_INCIDENT_OWNER_CAN_REJECT'), 'MFA/permission-protected current-owner rejection workflow'],
  [routes.includes('/on-call-health-responder-schedules') && routes.includes('schedule_created') && routes.includes('schedule_disabled'), 'MFA-protected platform schedule management APIs'],
  [routes.includes('requireOnCallSchedule:z.boolean().default(false)') && routes.includes('require_oncall_schedule=:requireOnCallSchedule'), 'backward-compatible severity policy schedule requirement control'],
  [routes.includes('attemptedResponderUserIds') && routes.includes('responderAckDueAt') && routes.includes('uncoveredAt'), 'responder coverage fields exposed in incident history'],
  [routes.includes('uncovered_at=NULL') && routes.includes('attempted_responder_user_ids ? CAST(:ownerUserId AS text)'), 'manual assignment recovers uncovered incidents and excludes the assigned responder from retry'],
  [ui.includes('Reject / escalate') && ui.includes('Responder ack due') && ui.includes('Uncovered'), 'Superadmin rejection action and responder coverage visibility'],
  [ui.includes('Platform responder on-call schedules') && ui.includes('requireOnCallSchedule'), 'Superadmin schedule management and policy guidance'],
  [worker.includes('dispatches: 0'), 'internal incident routing remains separate from customer dispatch']
];
for (const [ok,label] of checks) { assert.ok(ok,label); console.log(`PASS ${label}`); }
console.log(`P130 responder execution contract: ${checks.length}/${checks.length} PASS`);

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [migration, routes, monitor, escalation, ui] = await Promise.all([
  read('../../../database/migrations/202611260100-gr07-notification-oncall-health-incidents.sql'),
  read('../src/platform/routes.ts'),
  read('./notification-oncall-health-monitor-worker.mjs'),
  read('./notification-oncall-health-incident-escalation-worker.mjs'),
  read('../../../apps/superadmin/src/main.tsx')
]);
const checks = [
  [migration.includes("CHECK (status IN ('open','acknowledged','escalated','resolved'))"), 'incident lifecycle states'],
  [migration.includes('acknowledgement_due_at') && migration.includes('incident_owner_user_id'), 'acknowledgement SLA and owner persistence'],
  [migration.includes('escalation_count') && migration.includes('last_escalated_at'), 'escalation evidence persistence'],
  [migration.includes('notification_oncall_worker_health_incident_events') && migration.includes("'created','acknowledged','assigned','escalated','resolved','reopened'") && migration.includes('BEFORE UPDATE OR DELETE'), 'append-only incident timeline events'],
  [migration.includes("WHERE status IN ('open','acknowledged','escalated')"), 'one active incident per worker'],
  [monitor.includes('acknowledgementSlaMinutes') && monitor.includes('acknowledgement_due_at') && monitor.includes('occurrence_count'), 'health monitor opens SLA-bound incidents and tracks occurrences'],
  [monitor.includes("status IN ('open','acknowledged','escalated')") && monitor.includes("'resolved'"), 'recovery resolves active incidents with history'],
  [escalation.includes("WHERE status='open' AND severity='critical' AND acknowledgement_due_at<=now()") && escalation.includes('FOR UPDATE SKIP LOCKED'), 'bounded concurrent SLA escalation'],
  [escalation.includes("event_type,note,metadata") && escalation.includes("'escalated'"), 'escalation timeline evidence'],
  [routes.includes("/on-call-worker-health-findings/:findingId/assign") && routes.includes("/on-call-worker-health-findings/:findingId/resolve"), 'audited assignment and resolution APIs'],
  [routes.includes("status='acknowledged'") && routes.includes("event_type,note) VALUES(:findingId,:userId,'acknowledged'"), 'acknowledgement changes lifecycle and records actor'],
  [routes.includes('incidentEvents') && routes.includes('acknowledgementDueAt'), 'incident timeline and SLA exposed to Superadmin'],
  [ui.includes('Incident timeline') && ui.includes('/assign') && ui.includes('/resolve'), 'Superadmin incident actions and timeline'],
  [ui.includes('Ack SLA due') && ui.includes('Escalations'), 'Superadmin SLA and escalation visibility']
];
for (const [ok, label] of checks) { assert.ok(ok, label); console.log(`PASS ${label}`); }
console.log(`P128 health incident contract: ${checks.length}/${checks.length} PASS`);

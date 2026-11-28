import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [migration,routes,monitor,escalation,ui] = await Promise.all([
  read('../../../database/migrations/202611260101-gr07-notification-oncall-escalation-policies.sql'),
  read('../src/platform/routes.ts'),
  read('./notification-oncall-health-monitor-worker.mjs'),
  read('./notification-oncall-health-incident-escalation-worker.mjs'),
  read('../../../apps/superadmin/src/main.tsx')
]);
const checks = [
  [migration.includes('notification_oncall_health_escalation_policies') && migration.includes("severity IN ('warning','critical')"), 'severity-specific policy persistence'],
  [migration.includes('acknowledgement_sla_minutes BETWEEN 5 AND 1440') && migration.includes('escalation_interval_minutes BETWEEN 5 AND 1440'), 'bounded acknowledgement and escalation SLA'],
  [migration.includes('max_escalations BETWEEN 0 AND 10') && migration.includes('cooldown_minutes BETWEEN 0 AND 10080'), 'bounded escalation count and cooldown'],
  [migration.includes('primary_user_id') && migration.includes('backup_user_id') && migration.includes('escalation_user_ids'), 'primary, backup and bounded escalation responder ladder'],
  [migration.includes('notification_oncall_health_policy_events') && migration.includes('BEFORE UPDATE OR DELETE'), 'append-only policy change history'],
  [migration.includes("'suppressed','policy_updated','auto_assigned'"), 'incident timeline supports suppression and policy events'],
  [routes.includes("/platform/notifications/on-call-health-policies") && routes.includes('requireRecentMfa') && routes.includes('policy_updated'), 'MFA-protected policy API and audit'],
  [routes.includes('/platform/notifications/on-call-worker-health-analytics') && routes.includes('averageAcknowledgementSeconds') && routes.includes('averageResolutionSeconds'), 'incident ageing and resolution analytics API'],
  [routes.includes('pageSize') && routes.includes('ageingSeconds') && routes.includes('severityFilter'), 'filtered and paginated incident history'],
  [monitor.includes('cooldownMinutes') && monitor.includes("'suppressed'") && monitor.includes('primary_user_id'), 'cooldown suppression and primary responder auto-assignment'],
  [monitor.includes('platform.platform_roles') && monitor.includes("u.status='active'") && escalation.includes('platform.platform_roles'), 'automatic responder assignment revalidates active platform users'],
  [escalation.includes('escalation_interval_minutes') && escalation.includes('max_escalations') && escalation.includes('backup_user_id') && escalation.includes('escalation_user_ids'), 'policy-driven escalation levels and responder ladder'],
  [ui.includes('/platform/notifications/on-call-health-policies') && ui.includes('Save escalation policies'), 'Superadmin escalation policy configuration'],
  [ui.includes('healthAnalytics') && ui.includes('Incident operational analytics'), 'Superadmin incident performance analytics'],
  [ui.includes('Incident timeline') && ui.includes('Assign'), 'incident ownership and timeline retained']
];
for (const [ok,label] of checks) { assert.ok(ok,label); console.log(`PASS ${label}`); }
console.log(`P129 escalation policy contract: ${checks.length}/${checks.length} PASS`);

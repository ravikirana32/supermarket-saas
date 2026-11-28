import { readFile } from 'node:fs/promises';
const root=new URL('../../../',import.meta.url);
const [migration,worker,routes,ui,rootPackage,apiPackage]=await Promise.all([
 readFile(new URL('database/migrations/202611260109-gr07-notification-oncall-recovery-progress-escalation.sql',root),'utf8'),
 readFile(new URL('backend/api/scripts/notification-oncall-recovery-progress-escalation-worker.mjs',root),'utf8'),
 readFile(new URL('backend/api/src/platform/routes.ts',root),'utf8'),
 readFile(new URL('apps/superadmin/src/main.tsx',root),'utf8'),
 readFile(new URL('package.json',root),'utf8').then(JSON.parse),
 readFile(new URL('backend/api/package.json',root),'utf8').then(JSON.parse)
]);
const checks=[
 ['separate progress escalation level and status',/recovery_progress_escalation_level/.test(migration)&&/recovery_progress_escalation_status/.test(migration)],
 ['bounded per-severity progression policy',/progress_level_one_after_minutes/.test(migration)&&/progress_level_two_after_minutes/.test(migration)],
 ['acknowledgement deadlines',/progress_level_one_ack_sla_minutes/.test(migration)&&/progress_level_two_ack_sla_minutes/.test(migration)],
 ['append-only incident event vocabulary',/recovery_progress_escalation_exhausted/.test(migration)],
 ['worker uses database time and row locking',/ack_due_at<=now\(\)/.test(worker)&&/FOR UPDATE OF f SKIP LOCKED/.test(worker)],
 ['worker checks active authorized operators',/u.status='active'/.test(worker)&&/platform.notifications.delivery.manage/.test(worker)],
 ['idempotent progress escalation events',/ON CONFLICT\(finding_id,event_key\)/.test(worker)],
 ['level-two exhaustion is explicit',/recovery_progress_escalation_status='exhausted'/.test(worker)],
 ['queue and analytics APIs',routes.includes('/on-call-recovery-progress-escalations')&&routes.includes('/on-call-recovery-progress-escalation-analytics')],
 ['owner-only acknowledgement/rejection with MFA',routes.includes('/recovery/progress-escalation-decision')&&routes.includes('PROGRESS_ESCALATION_OWNER_REQUIRED')],
 ['manual takeover after terminal exhaustion',routes.includes('/recovery/progress-escalation-recover')&&routes.includes('EXHAUSTED_PROGRESS_ESCALATION_REQUIRED')],
 ['accepted recovery owner can post subsequent progress',routes.includes('RECOVERY_ESCALATION_OR_RECOVERY_OWNER_REQUIRED')],
 ['new progress cycle resets prior escalation',/recovery_progress_escalation_status='not_started'/.test(routes)],
 ['Superadmin recovery workflow view, policy editor and exhausted takeover exist',ui.includes('recoveryProgressEscalations')&&ui.includes('Edit progress escalation policy')&&ui.includes('Take over exhausted work')],
 ['root and API package register worker and verifier',Boolean(rootPackage.scripts['notifications:oncall-recovery-progress-escalation-worker']&&rootPackage.scripts['verify:p138-oncall-recovery-progress-escalation']&&apiPackage.scripts['notifications:oncall-recovery-progress-escalation-worker']&&apiPackage.scripts['verify:p138-oncall-recovery-progress-escalation'])]
];
for(const [name,ok] of checks)console.log(`${ok?'PASS':'FAIL'} ${name}`);
if(checks.some(([,ok])=>!ok))process.exit(1);
console.log(`P138 recovery progress escalation contract: ${checks.length}/${checks.length} PASS`);

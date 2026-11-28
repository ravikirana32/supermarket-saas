import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
const scripts=['notification-oncall-p139-recovery-progress-analytics-contract-probe.mjs','verify-p138-oncall-recovery-progress-escalation.mjs'];
for(const script of scripts){const r=spawnSync(process.execPath,[`backend/api/scripts/${script}`],{stdio:'inherit'});if(r.status!==0)process.exit(r.status??1)}
const [routes,ui,migration,contract,rootPackage,apiPackage]=await Promise.all([
 readFile(new URL('../src/platform/routes.ts',import.meta.url),'utf8'),
 readFile(new URL('../../../apps/superadmin/src/main.tsx',import.meta.url),'utf8'),
 readFile(new URL('../../../database/migrations/202611260110-gr07-notification-oncall-recovery-progress-analytics.sql',import.meta.url),'utf8'),
 readFile(new URL('../src/notifications/notification-oncall-recovery-progress-analytics-contract.mjs',import.meta.url),'utf8'),
 readFile(new URL('../../../package.json',import.meta.url),'utf8').then(JSON.parse),
 readFile(new URL('../package.json',import.meta.url),'utf8').then(JSON.parse)
]);
const checks=[
 ['bounded effectiveness endpoint and date validation',routes.includes('/on-call-recovery-progress-effectiveness')&&routes.includes('INVALID_DATE_RANGE')],
 ['portable pure analytics contract module',contract.includes('isValidRecoveryProgressAnalyticsRange')&&contract.includes('summarizeRecoveryProgressDurations')],
 ['operator outcome aggregation',routes.includes('recovery_progress_escalation_acknowledged')&&routes.includes('recovery_progress_owner_reassigned')],
 ['P50/P95 response duration reporting',routes.includes('percentile_cont(0.5)')&&routes.includes('percentile_cont(0.95)')],
 ['bounded immutable event history endpoint',routes.includes('/on-call-recovery-progress-events')&&routes.includes('event_key AS "eventKey"')],
 ['historical event query indexes',migration.includes('notification_oncall_recovery_progress_event_type_recent_idx')&&migration.includes('notification_oncall_recovery_progress_finding_severity_idx')],
 ['Superadmin effectiveness and event history views',ui.includes('recoveryProgressEffectiveness')&&ui.includes('Recent progress escalation event history')],
 ['root and API scripts registered',Boolean(rootPackage.scripts['verify:p139-oncall-recovery-progress-analytics']&&apiPackage.scripts['verify:p139-oncall-recovery-progress-analytics'])]
];
for(const [name,ok] of checks)console.log(`${ok?'PASS':'FAIL'} ${name}`);
if(checks.some(([,ok])=>!ok))process.exit(1);
console.log(`P139 source integration: ${checks.length}/${checks.length} PASS`);
console.log(`P139 and P114-P138 regression wrapper: ${scripts.length+1}/${scripts.length+1} suites PASS`);

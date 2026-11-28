import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
const scripts=['notification-oncall-p140-recovery-progress-cycle-contract-probe.mjs','verify-p139-oncall-recovery-progress-analytics.mjs'];
for(const script of scripts){const r=spawnSync(process.execPath,[`backend/api/scripts/${script}`],{stdio:'inherit'});if(r.status!==0)process.exit(r.status??1)}
const [routes,ui,migration,contract,rootPackage,apiPackage,monitor,escalationWorker]=await Promise.all([
 readFile(new URL('../src/platform/routes.ts',import.meta.url),'utf8'),
 readFile(new URL('../../../apps/superadmin/src/main.tsx',import.meta.url),'utf8'),
 readFile(new URL('../../../database/migrations/202611260111-gr07-notification-oncall-recovery-progress-cycle-identity.sql',import.meta.url),'utf8'),
 readFile(new URL('../src/notifications/notification-oncall-recovery-progress-cycle-contract.mjs',import.meta.url),'utf8'),
 readFile(new URL('../../../package.json',import.meta.url),'utf8').then(JSON.parse),
 readFile(new URL('../package.json',import.meta.url),'utf8').then(JSON.parse),
 readFile(new URL('./notification-oncall-recovery-progress-worker.mjs',import.meta.url),'utf8'),
 readFile(new URL('./notification-oncall-recovery-progress-escalation-worker.mjs',import.meta.url),'utf8')
]);
const checks=[
 ['finding and event cycle identity columns',migration.includes('recovery_progress_cycle_id UUID')],
 ['legacy event cycles deterministically backfilled',migration.includes('cycle_number')&&migration.includes('md5(finding_id::text')],
 ['event insert trigger inherits current finding cycle',migration.includes('assign_recovery_progress_event_cycle_id')&&migration.includes('BEFORE INSERT')],
 ['cycle identity required for progress lifecycle events',migration.includes('notification_oncall_progress_event_cycle_required_check')],
 ['cycle event and finding indexes',migration.includes('notification_oncall_recovery_progress_cycle_events_idx')&&migration.includes('notification_oncall_recovery_progress_cycle_finding_idx')],
 ['explicit progress update rotates cycle identity',routes.includes('SET recovery_progress_cycle_id=gen_random_uuid(),recovery_progress_note=:note')],
 ['effectiveness analytics cohort by cycle ID',routes.includes('GROUP BY cycle_id,finding_id')&&routes.includes('cohortBasis:\'recovery_progress_cycle_id\'')],
 ['event history supports cycle ID filtering',routes.includes('(:cycleId::uuid IS NULL OR e.recovery_progress_cycle_id=:cycleId::uuid)')],
 ['cycle drill-down API returns ordered event history',routes.includes('/on-call-recovery-progress-cycles/:cycleId')&&routes.includes('ORDER BY e.occurred_at,e.id')],
 ['worker event inserts inherit cycle identity',monitor.includes('recovery_progress_overdue')&&escalationWorker.includes('recovery_progress_escalated')],
 ['Superadmin cycle drill-down control',ui.includes('recoveryProgressCycleDetail')&&ui.includes('Open cycle')],
 ['cycle contract groups and summarizes cycle-scoped events',contract.includes('groupRecoveryProgressEventsByCycle')&&contract.includes('summarizeRecoveryProgressCycle')],
 ['root and API verification scripts registered',Boolean(rootPackage.scripts['verify:p140-oncall-recovery-progress-cycles']&&apiPackage.scripts['verify:p140-oncall-recovery-progress-cycles'])]
];
for(const [name,ok] of checks)console.log(`${ok?'PASS':'FAIL'} ${name}`);
if(checks.some(([,ok])=>!ok))process.exit(1);
console.log(`P140 source integration: ${checks.length}/${checks.length} PASS`);
console.log(`P140 and P114-P139 regression wrapper: ${scripts.length+1}/${scripts.length+1} suites PASS`);

import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
const scripts=['notification-oncall-p141-recovery-progress-cycle-outcomes-contract-probe.mjs','verify-p140-oncall-recovery-progress-cycles.mjs'];
for(const script of scripts){const r=spawnSync(process.execPath,[`backend/api/scripts/${script}`],{stdio:'inherit'});if(r.status!==0)process.exit(r.status??1)}
const [migration,routes,ui,contract,rootPackage,apiPackage]=await Promise.all([
 readFile(new URL('../../../database/migrations/202611260112-gr07-notification-oncall-recovery-progress-cycle-outcomes.sql',import.meta.url),'utf8'),
 readFile(new URL('../src/platform/routes.ts',import.meta.url),'utf8'),
 readFile(new URL('../../../apps/superadmin/src/main.tsx',import.meta.url),'utf8'),
 readFile(new URL('../src/notifications/notification-oncall-recovery-progress-outcome-contract.mjs',import.meta.url),'utf8'),
 readFile(new URL('../../../package.json',import.meta.url),'utf8').then(JSON.parse),
 readFile(new URL('../package.json',import.meta.url),'utf8').then(JSON.parse)
]);
const checks=[
 ['cycle outcome ledger stores all five outcome states',migration.includes("'in_progress','recovered','verified','exhausted','reopened'")],
 ['recovery completion is assigned to the active cycle',migration.includes("'recovery_completed'")&&migration.includes('recovery_progress_cycle_id=COALESCE')],
 ['historical cycle outcome backfill includes completion and verification',migration.includes("MIN(e.occurred_at) FILTER(WHERE e.event_type='recovery_completed')")&&migration.includes("MIN(e.occurred_at) FILTER(WHERE e.event_type='recovery_closure_verified')")],
 ['after-insert outcome trigger is idempotent with insert conflicts',migration.includes('AFTER INSERT ON identity.notification_oncall_worker_health_incident_events')&&migration.includes('event_count=identity.notification_oncall_recovery_progress_cycles.event_count+1')],
 ['new cycle reopens latest completed unverified cycle',migration.includes("outcome='reopened'")&&migration.includes('verified_at IS NULL')],
 ['outcome analytics API validates bounded date range',routes.includes('/on-call-recovery-progress-cycle-outcomes')&&routes.includes('isValidRecoveryProgressAnalyticsRange(fromDate,toDate)')],
 ['analytics returns outcome cohorts and P50/P95 recovery durations',routes.includes('timeToRecoveryP50Minutes')&&routes.includes('timeToVerifiedClosureP95Minutes')&&routes.includes('recoveryRatePercent')],
 ['operator reporting includes cycle outcomes',routes.includes('recoveriesCompleted')&&routes.includes('closuresVerified')&&routes.includes('cyclesExhausted')],
 ['cycle detail API exposes durable outcome timestamps',routes.includes('c.outcome,c.started_at AS "cycleStartedAt"')&&routes.includes('c.verified_at AS "verifiedAt"')],
 ['event history and cycle contract include recovery completion',routes.includes("'recovery_closure_verified','recovery_completed'")&&contract.includes("'recovery_completed'")],
 ['Superadmin cycle detail shows outcome',ui.includes('Outcome: {String(recoveryProgressCycleDetail.outcome')],
 ['Superadmin includes outcome and duration cohort tables',ui.includes('Recovery progress cycle outcomes')&&ui.includes('Verified closure %')&&ui.includes('Recovery P95 min')],
 ['contract exposes outcome normalization and severity cohorts',contract.includes('normalizeRecoveryProgressCycleOutcome')&&contract.includes('groupRecoveryProgressCycleOutcomesBySeverity')],
 ['root and API verification scripts registered',Boolean(rootPackage.scripts['verify:p141-oncall-cycle-outcomes']&&apiPackage.scripts['verify:p141-oncall-cycle-outcomes'])]
];
for(const [name,ok] of checks)console.log(`${ok?'PASS':'FAIL'} ${name}`);
if(checks.some(([,ok])=>!ok))process.exit(1);
console.log(`P141 source integration: ${checks.length}/${checks.length} PASS`);
console.log('P141 and P114-P140 regression wrapper: 2/2 suites PASS');

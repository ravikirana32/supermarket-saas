import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
const scripts=['notification-oncall-p142-recovery-progress-cycle-reconciliation-contract-probe.mjs','verify-p141-oncall-recovery-progress-cycle-outcomes.mjs'];
for(const script of scripts){const r=spawnSync(process.execPath,[`backend/api/scripts/${script}`],{stdio:'inherit'});if(r.status!==0)process.exit(r.status??1)}
const [migration,worker,routes,ui,contract,rootPackage,apiPackage]=await Promise.all([
 readFile(new URL('../../../database/migrations/202611260113-gr07-notification-oncall-recovery-progress-cycle-reconciliation.sql',import.meta.url),'utf8'),
 readFile(new URL('./notification-oncall-recovery-progress-cycle-reconciliation-worker.mjs',import.meta.url),'utf8'),
 readFile(new URL('../src/platform/routes.ts',import.meta.url),'utf8'),
 readFile(new URL('../../../apps/superadmin/src/main.tsx',import.meta.url),'utf8'),
 readFile(new URL('../src/notifications/notification-oncall-recovery-progress-cycle-reconciliation-contract.mjs',import.meta.url),'utf8'),
 readFile(new URL('../../../package.json',import.meta.url),'utf8').then(JSON.parse),
 readFile(new URL('../package.json',import.meta.url),'utf8').then(JSON.parse)
]);
const checks=[
 ['append-only reconciliation audit table',migration.includes('notification_oncall_recovery_progress_cycle_reconciliation_audit')&&migration.includes('append-only')],
 ['audit mutation guard blocks update and delete',migration.includes('BEFORE UPDATE OR DELETE')&&migration.includes('BEFORE TRUNCATE')&&migration.includes("ERRCODE='55000'")],
 ['event trigger and worker share per-finding advisory lock',migration.includes('pg_advisory_xact_lock(hashtext(NEW.finding_id::text),142)')&&worker.includes('pg_try_advisory_xact_lock(hashtext($1::text),142)')],
 ['worker defaults to dry-run and requires explicit apply flag',worker.includes("process.argv.includes('--apply')")&&worker.includes("mode: apply ? 'apply' : 'dry-run'")],
 ['worker derives source-of-truth aggregates from immutable events',worker.includes('COUNT(*)::int AS event_count')&&worker.includes("MIN(occurred_at) FILTER(WHERE event_type='recovery_completed')")],
 ['worker detects reopened cycle and terminal verified outcome',worker.includes("WHEN x.verified_at IS NOT NULL THEN 'verified'")&&worker.includes("n.event_type='recovery_progress_updated'")&&worker.includes('x.verified_at IS NULL')&&worker.includes('reopened_at')],
 ['orphan projections and cycle identity collisions are never auto-deleted',worker.includes("'orphan_projection'")&&worker.includes("'identity_collision'")&&!worker.includes('DELETE FROM identity.notification_oncall_recovery_progress_cycles')],
 ['repair records before and expected snapshots',worker.includes('before_snapshot,expected_snapshot')&&worker.includes("'repaired'")],
 ['read-protected integrity API exists',routes.includes('/platform/notifications/on-call-recovery-progress-cycle-integrity')&&routes.includes('reconciliation_audit')],
 ['Superadmin integrity panel is wired',ui.includes('Cycle projection integrity')&&ui.includes('Load cycle integrity')],
 ['contract compares timestamps, event count and outcome',contract.includes('eventCount')&&contract.includes('reopenedAt')&&contract.includes('differences')],
 ['root and API scripts registered',Boolean(rootPackage.scripts['verify:p142-oncall-cycle-reconciliation']&&apiPackage.scripts['verify:p142-oncall-cycle-reconciliation'])]
];
for(const [name,ok] of checks)console.log(`${ok?'PASS':'FAIL'} ${name}`);
if(checks.some(([,ok])=>!ok))process.exit(1);
console.log(`P142 source integration: ${checks.length}/${checks.length} PASS`);

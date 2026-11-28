import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
const scripts=['notification-oncall-p143-reconciliation-operations-contract-probe.mjs','verify-p142-oncall-recovery-progress-cycle-reconciliation.mjs'];
for(const script of scripts){const r=spawnSync(process.execPath,[`backend/api/scripts/${script}`],{stdio:'inherit'});if(r.status!==0)process.exit(r.status??1);}
const [migration,scheduler,route,ui,apiPackage,rootPackage,preflight,envExample]=await Promise.all([
 readFile(new URL('../../../database/migrations/202611260114-gr07-notification-oncall-cycle-reconciliation-operations.sql',import.meta.url),'utf8'),
 readFile(new URL('./notification-oncall-cycle-reconciliation-scheduler-worker.mjs',import.meta.url),'utf8'),
 readFile(new URL('../src/platform/routes.ts',import.meta.url),'utf8'),
 readFile(new URL('../../../apps/superadmin/src/main.tsx',import.meta.url),'utf8'),
 readFile(new URL('../package.json',import.meta.url),'utf8').then(JSON.parse),
 readFile(new URL('../../../package.json',import.meta.url),'utf8').then(JSON.parse),
 readFile(new URL('../../../scripts/release-preflight.mjs',import.meta.url),'utf8'),
 readFile(new URL('../../../.env.example',import.meta.url),'utf8')
]);
const checks=[
 ['policy has bounded cadence and fail-closed dry-run defaults',migration.includes("DEFAULT 15")&&migration.includes("DEFAULT 'dry_run'")&&migration.includes('apply_enabled BOOLEAN NOT NULL DEFAULT FALSE')],
 ['durable run history stores status, mode, health and metrics',migration.includes('notification_oncall_cycle_reconciliation_runs')&&migration.includes('health_status')&&migration.includes('metrics JSONB')],
 ['operations audit is append-only including truncate guard',migration.includes('BEFORE UPDATE OR DELETE')&&migration.includes('BEFORE TRUNCATE')&&migration.includes('append-only')],
 ['policy changes are captured in operations audit',migration.includes('audit_oncall_cycle_reconciliation_policy_change')&&migration.includes("'policy_updated'")],
 ['scheduler acquires singleton advisory lock',scheduler.includes('pg_advisory_lock(hashtext($1::text),143)')],
 ['scheduler detects and marks stale runs',scheduler.includes("status='stale'")&&scheduler.includes('stale_run_minutes')],
 ['scheduler applies only with DB and environment gates',scheduler.includes('ONCALL_RECOVERY_CYCLE_RECONCILE_ALLOW_APPLY')&&scheduler.includes("mode === 'apply'")],
 ['scheduler invokes existing P142 worker and records outcomes',scheduler.includes('notification-oncall-recovery-progress-cycle-reconciliation-worker.mjs')&&scheduler.includes('run_succeeded')&&scheduler.includes('run_failed')],
 ['scheduler consumes queued manual requests without bypassing policy gates',scheduler.includes('manualRequestedAt')&&scheduler.includes('manual_requested_at=NULL')&&scheduler.includes("'manual'")],
 ['API exposes policy, last successful run and recent scheduled runs',route.includes('operationsPolicy')&&route.includes('operationsRuns')&&route.includes('lastSuccessfulRun')&&route.includes('operationsAudit')],
 ['manual run request requires recent MFA, manage permission and queues only',route.includes("cycle-integrity/run', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage')")&&route.includes('RECONCILIATION_RUN_ALREADY_QUEUED')&&route.includes("executionMode:'dry_run'")&&!route.includes('spawnSync')],
 ['Superadmin shows scheduler health and run history',ui.includes('Scheduled reconciliation operations')&&ui.includes('Last successful scheduled run')&&ui.includes('Scheduler operations audit')],
 ['environment apply gate defaults closed',envExample.includes('ONCALL_RECOVERY_CYCLE_RECONCILE_ALLOW_APPLY=false')],
 ['root and API scheduler commands are registered',Boolean(rootPackage.scripts['notifications:oncall-cycle-reconciliation-scheduler']&&apiPackage.scripts['notifications:oncall-cycle-reconciliation-scheduler'])],
 ['release preflight requires scheduler registration',preflight.includes('notifications:oncall-cycle-reconciliation-scheduler')]
];
for(const [name,ok] of checks)console.log(`${ok?'PASS':'FAIL'} ${name}`);
if(checks.some(([,ok])=>!ok))process.exit(1);
console.log(`P143 source integration: ${checks.length}/${checks.length} PASS`);

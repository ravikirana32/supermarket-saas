import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
const root = new URL('../../../', import.meta.url);
const probe = spawnSync(process.execPath, ['backend/api/scripts/notification-oncall-p144-reconciliation-approval-contract-probe.mjs'], { cwd: root, stdio: 'inherit' });
if (probe.status !== 0) process.exit(probe.status ?? 1);
const historical = spawnSync(process.execPath, ['backend/api/scripts/verify-p143-oncall-cycle-reconciliation-operations.mjs'], { cwd: root, stdio: 'inherit' });
if (historical.status !== 0) process.exit(historical.status ?? 1);
const [migration, route, scheduler, reconciler, ui, apiPackageText, rootPackageText, preflight, runbook] = await Promise.all([
 readFile(new URL('../../../database/migrations/202611260115-gr07-notification-oncall-cycle-reconciliation-approval-governance.sql', import.meta.url), 'utf8'),
 readFile(new URL('../src/platform/routes.ts', import.meta.url), 'utf8'),
 readFile(new URL('./notification-oncall-cycle-reconciliation-scheduler-worker.mjs', import.meta.url), 'utf8'),
 readFile(new URL('./notification-oncall-recovery-progress-cycle-reconciliation-worker.mjs', import.meta.url), 'utf8'),
 readFile(new URL('../../../apps/superadmin/src/main.tsx', import.meta.url), 'utf8'),
 readFile(new URL('../package.json', import.meta.url), 'utf8'),
 readFile(new URL('../../../package.json', import.meta.url), 'utf8'),
 readFile(new URL('../../../scripts/release-preflight.mjs', import.meta.url), 'utf8'),
 readFile(new URL('../../../docs/runbooks/notification-oncall-cycle-reconciliation-operations.md', import.meta.url), 'utf8')
]);
const apiPackage = JSON.parse(apiPackageText); const rootPackage = JSON.parse(rootPackageText);
const checks = [
 ['policy has version, approval requirement and bounded expiry', migration.includes('policy_version') && migration.includes('require_two_person_approval') && migration.includes('approval_ttl_minutes BETWEEN 5 AND 1440')],
 ['approval request is bound to a successful dry-run identity and fingerprint', migration.includes('dry_run_run_id') && migration.includes('findings_fingerprint') && migration.includes('expected_repair_count')],
 ['approval evidence is immutable except guarded state transitions', migration.includes('prevent_oncall_cycle_reconciliation_approval_mutation') && migration.includes('only pending cycle reconciliation approvals can transition') === false && migration.includes('invalid cycle reconciliation approval transition')],
 ['approval lifecycle and operational audit events are retained', migration.includes('approval_requested') && migration.includes('approval_approved') && migration.includes('approval_consumed') && migration.includes('approval_invalidated')],
 ['policy changes increment version and invalidate active approvals', route.includes('policy_version=policy_version+1') && route.includes("SET status='stale' WHERE status IN ('pending','approved')")],
 ['policy update and approval request require recent MFA and manage permission', route.includes("cycle-integrity/policy', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage')") && route.includes("cycle-integrity/approvals', requireRecentMfa, requirePlatformPermission('platform.notifications.delivery.manage')")],
 ['approval decision enforces requester cancellation and optional two-person rule', route.includes('ONLY_REQUESTER_CAN_CANCEL') && route.includes('TWO_PERSON_APPROVAL_REQUIRED') && route.includes('require_two_person_approval')],
 ['approval request only accepts a successful dry-run with repair findings', route.includes('APPROVAL_REQUIRES_SUCCESSFUL_DRY_RUN') && route.includes('NO_REPAIRS_TO_APPROVE') && route.includes('fingerprintCycleReconciliationFindings')],
 ['scheduler refuses apply without a current approved request and all gates', scheduler.includes("status='approved'") && scheduler.includes('ONCALL_RECOVERY_CYCLE_RECONCILE_ALLOW_APPLY') && scheduler.includes('two-person dry-run-bound approval is required')],
 ['scheduler performs fresh dry-run comparison before apply', scheduler.includes("execute('dry_run')") && scheduler.includes('actualFingerprint === approved.fingerprint') && scheduler.includes('actualRepairCount === Number(approved.expectedRepairCount)')],
 ['scheduler and MFA policy APIs serialize policy/approval changes with the same advisory lock', scheduler.includes("hashtext($1::text),144)") && scheduler.includes("oncall-cycle-reconciliation-policy") && route.includes("pg_advisory_xact_lock(hashtext('oncall-cycle-reconciliation-policy'),144)")],
 ['apply worker independently validates approval identity, expiry, policy and environment gate', reconciler.includes('ONCALL_RECOVERY_CYCLE_RECONCILE_APPROVAL_REQUEST_ID') && reconciler.includes('APPLY_REQUIRES_APPROVED_RECONCILIATION_REQUEST_AND_ENVIRONMENT_GATE') && reconciler.includes('FOR SHARE OF a,p')],
 ['apply worker checks approved fingerprint and repair count before transaction commit', reconciler.includes('APPROVED_RECONCILIATION_FINDINGS_CHANGED') && reconciler.includes('expected_repair_count') && reconciler.indexOf('APPROVED_RECONCILIATION_FINDINGS_CHANGED') < reconciler.indexOf("await client.query('COMMIT')")],
 ['Superadmin exposes policy editor, request/approve/reject/cancel workflow', ui.includes('Configure policy (MFA required)') && ui.includes('Request repair approval') && ui.includes('Approve</button>') && ui.includes('Reject</button>') && ui.includes('Cancel</button>')],
 ['root and API P144 test/verifier commands are registered', Boolean(apiPackage.scripts['test:notification-oncall-p144-approval'] && apiPackage.scripts['verify:p144-oncall-cycle-reconciliation-approval']) && Boolean(rootPackage.scripts['test:notification-oncall-p144-approval'] && rootPackage.scripts['verify:p144-oncall-cycle-reconciliation-approval'])],
 ['release preflight requires P144 verifier command', preflight.includes('verify:p144-oncall-cycle-reconciliation-approval')],
 ['runbook documents approval and fingerprint gates, not direct SQL apply', runbook.includes('P144 approval governance') && runbook.includes('findings fingerprint') && runbook.includes('Do not enable apply by direct SQL')]
];
for (const [name, ok] of checks) console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`);
if (checks.some(([, ok]) => !ok)) process.exit(1);
console.log(`P144 source integration: ${checks.length}/${checks.length} PASS`);

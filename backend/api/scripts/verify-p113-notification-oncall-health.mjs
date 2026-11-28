import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict';
const root=path.resolve(new URL('../../..',import.meta.url).pathname);
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const migration=read('database/migrations/202611260094-gr07-notification-oncall-coverage-health.sql');
const routes=read('backend/api/src/platform/routes.ts');
const worker=read('backend/api/scripts/notification-alert-oncall-coverage-health-worker.mjs');
const ui=read('apps/superadmin/src/main.tsx');
const contract=read('backend/api/src/notifications/notification-alert-oncall-health-contract.ts');
const checks=[
 ['tenant RLS findings',migration.includes('FORCE ROW LEVEL SECURITY')&&migration.includes('notification_alert_oncall_coverage_findings_tenant_policy')],
 ['append-only event history',migration.includes('reject_notification_alert_oncall_coverage_event_mutation')&&migration.includes('BEFORE UPDATE OR DELETE')],
 ['finding lifecycle states',migration.includes("('open','resolved')")&&migration.includes("('opened','refreshed','resolved')")],
 ['upcoming coverage gap detection',worker.includes("'upcoming_gap'")&&worker.includes("interval '24 hours'")],
 ['uncovered alert detection',worker.includes("'uncovered_alert'")&&worker.includes('owner_user_id IS NULL')],
 ['expired shift ownership detection',worker.includes("'owner_after_shift'")&&worker.includes('s.ends_at<=now()')],
 ['overlapping operator shift detection',worker.includes("'operator_overlap'")&&worker.includes('a.starts_at<b.ends_at')],
 ['idempotent finding identity',worker.includes('ON CONFLICT(tenant_id,finding_key)')],
 ['resolved stale findings',worker.includes("SET status='resolved'")&&worker.includes("'resolved'")],
 ['tenant-scoped coverage health API',routes.includes("/platform/notifications/alerts/on-call-coverage-health")&&routes.includes("set_config('app.tenant_id'")],
 ['operator workload view',routes.includes('openAlerts')&&routes.includes('capacity')],
 ['Superadmin coverage health display',ui.includes('On-call coverage health')&&ui.includes('Active operator workload')],
 ['stable contract key',contract.includes('coverageFindingKey')],
 ['no customer notification dispatch',worker.includes('stats')&&!worker.includes('notification_outbox')]
];
for(const [name,ok] of checks){assert.ok(ok,`FAIL ${name}`);console.log(`PASS ${name}`)}
console.log(`P113 source integration: ${checks.length}/${checks.length} PASS`);

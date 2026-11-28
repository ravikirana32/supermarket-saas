import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const [migration,telemetry,routes,ui,historyProbe,monitorWorker]=await Promise.all([
 read('../../../database/migrations/202611260099-gr07-notification-oncall-worker-health.sql'),
 read('./notification-oncall-worker-observability.mjs'),read('../src/platform/routes.ts'),
 read('../../../apps/superadmin/src/main.tsx'),read('./verify-p126-oncall-worker-history.mjs'),read('./notification-oncall-health-monitor-worker.mjs')
]);
const checks=[
 [migration.includes('CREATE TABLE IF NOT EXISTS identity.notification_oncall_worker_heartbeats'),'heartbeat persistence table'],
 [migration.includes('CREATE TABLE IF NOT EXISTS identity.notification_oncall_worker_health_findings'),'persistent health findings table'],
 [migration.includes('CHECK (heartbeat_interval_seconds BETWEEN 5 AND 300)'),'bounded heartbeat interval'],
 [migration.includes('acknowledged_by_user_id')&&migration.includes('acknowledgement_note'),'finding acknowledgement evidence'],
 [telemetry.includes('setInterval')&&telemetry.includes('heartbeat_at=now()'),'periodic running worker heartbeat'],
 [telemetry.includes('last_successful_run_at=CASE WHEN $3=\'succeeded\''),'last successful run timestamp'],
 [routes.includes("const workers=['oncall-handover','oncall-handover-ack']"),'fixed worker allow-list'],
 [routes.includes('heartbeat_delayed')&&routes.includes('heartbeat_stale')&&routes.includes('last_execution_failed'),'health state classification'],
 [routes.includes("ON CONFLICT(worker_name) WHERE status IN ('open','acknowledged','escalated')"),'idempotent open finding upsert'],
 [routes.includes('/on-call-worker-health-findings/:findingId/acknowledge')&&routes.includes('platform.notification.oncall_worker_health.acknowledged'),'audited finding acknowledgement'],
 [ui.includes('Worker health and heartbeat')&&ui.includes('workerHistory.healthFindings'),'Superadmin health monitoring'],
 [historyProbe.includes('P126 persistence contract'),'P126 history regression retained'],
 [monitorWorker.includes('notification_oncall_worker_health_findings')&&monitorWorker.includes('pool.end()'),'scheduled health monitor and connection cleanup'],
 [monitorWorker.includes("status='interrupted'")&&monitorWorker.includes('notification_oncall_worker_runs'),'stale running executions are reconciled as interrupted']
];
for(const [ok,label] of checks){assert.ok(ok,label);console.log(`PASS ${label}`)}
console.log(`P127 source integration: ${checks.length}/${checks.length} PASS`);

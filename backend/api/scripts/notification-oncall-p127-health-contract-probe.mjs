import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createOnCallWorkerTelemetry } from './notification-oncall-worker-observability.mjs';
const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const [migration,routes,ui,packageJson,monitorWorker]=await Promise.all([
  read('../../../database/migrations/202611260099-gr07-notification-oncall-worker-health.sql'),
  read('../src/platform/routes.ts'),read('../../../apps/superadmin/src/main.tsx'),read('../package.json'),read('./notification-oncall-health-monitor-worker.mjs')
]);
const packageConfig=JSON.parse(packageJson);
const calls=[];
const pool={query:async(sql,values)=>{calls.push({sql,values});return {rows:[],rowCount:1};}};
const logger={info(){},warn(){}};
const telemetry=createOnCallWorkerTelemetry({workerName:'oncall-handover',pool,logger});
await telemetry.start();
await telemetry.finish({outcome:'succeeded',stats:{tenants:1}});
const checks=[
  [migration.includes('notification_oncall_worker_heartbeats')&&migration.includes('heartbeat_interval_seconds'),'persistent worker heartbeat schema'],
  [migration.includes('notification_oncall_worker_health_findings')&&migration.includes('heartbeat_stale')&&migration.includes("WHERE status='open'"),'persistent operational findings with one-open-finding constraint'],
  [migration.includes('last_successful_run_at')&&migration.includes('process_status'),'last success and process state persistence'],
  [calls.some(c=>c.sql.includes('INSERT INTO identity.notification_oncall_worker_heartbeats')),'worker start writes initial heartbeat'],
  [calls.some(c=>c.sql.includes('UPDATE identity.notification_oncall_worker_heartbeats')&&c.values?.[2]==='succeeded'),'worker finish persists final status and heartbeat'],
  [routes.includes('/platform/notifications/on-call-worker-health')&&routes.includes("requirePlatformPermission('platform.notifications.delivery.read')"),'permission-protected health API'],
  [routes.includes('ONCALL_WORKER_DELAYED_SECONDS')&&routes.includes('ONCALL_WORKER_STALE_SECONDS')&&routes.includes('ONCALL_WORKER_RUNNING_STALE_SECONDS'),'configurable health thresholds'],
  [routes.includes('notification_oncall_worker_health_findings')&&routes.includes("status='resolved'"),'health finding open and recovery reconciliation'],
  [routes.includes('/on-call-worker-health-findings/:findingId/acknowledge')&&routes.includes('requireRecentMfa')&&routes.includes('platform.notifications.delivery.manage'),'MFA-protected operational finding acknowledgement'],
  [ui.includes('Worker health and heartbeat')&&ui.includes('Operational health findings')&&ui.includes('/platform/notifications/on-call-worker-health'),'Superadmin health and findings views'],
  [packageConfig.scripts['test:notification-oncall-p127-health-contract']&&packageConfig.scripts['verify:p127-oncall-worker-health']&&packageConfig.scripts['notifications:oncall-health-monitor'],'P127 package scripts'],
  [monitorWorker.includes('ONCALL_WORKER_STALE_SECONDS')&&monitorWorker.includes('notification_oncall_worker_health_findings')&&monitorWorker.includes('pool.end()'),'scheduled health monitor reconciles findings and closes its pool'],
  [monitorWorker.includes("status='interrupted'")&&monitorWorker.includes('notification_oncall_worker_runs'),'stale worker recovery marks abandoned runs interrupted']
];
for(const [ok,label] of checks){assert.ok(ok,label);console.log(`PASS ${label}`)}
console.log(`P127 health contract: ${checks.length}/${checks.length} PASS`);

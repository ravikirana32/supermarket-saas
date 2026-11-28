import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const [migration,telemetry,retry,handover,ack,routes,ui,probe]=await Promise.all([
 read('../../../database/migrations/202611260098-gr07-notification-oncall-worker-history.sql'),
 read('./notification-oncall-worker-observability.mjs'),read('./notification-oncall-worker-retry.mjs'),
 read('./notification-alert-oncall-handover-worker.mjs'),read('./notification-alert-handover-ack-worker.mjs'),
 read('../src/platform/routes.ts'),read('../../../apps/superadmin/src/main.tsx'),read('./notification-oncall-p126-persistence-contract-probe.mjs')
]);
const checks=[
 [migration.includes('notification_oncall_worker_runs')&&migration.includes('notification_oncall_worker_batches')&&migration.includes('notification_oncall_worker_events'),'durable run, tenant batch and retry event tables'],
 [migration.includes('ENABLE ROW LEVEL SECURITY')&&migration.includes('FORCE ROW LEVEL SECURITY')&&migration.includes("current_setting('app.tenant_id',true)"),'forced tenant RLS for batch and retry history'],
 [telemetry.includes('INSERT INTO identity.notification_oncall_worker_runs')&&telemetry.includes('UPDATE identity.notification_oncall_worker_runs'),'run start and completion persistence'],
 [telemetry.includes('notification_oncall_worker_batches')&&telemetry.includes('notification_oncall_worker_events'),'batch and retry persistence'],
 [retry.includes('await options.telemetry?.retry?.')&&retry.includes('tenantId'),'awaited tenant-scoped retry recording'],
 [handover.includes("createOnCallWorkerTelemetry({ workerName: 'oncall-handover', pool })")&&ack.includes("createOnCallWorkerTelemetry({ workerName: 'oncall-handover-ack', pool })"),'both workers connected to durable telemetry'],
 [routes.includes('/platform/notifications/on-call-worker-history')&&routes.includes("requirePlatformPermission('platform.notifications.delivery.read')"),'permission-protected monitoring API'],
 [ui.includes('Persistent on-call worker monitoring')&&ui.includes('workerHistory.batches')&&ui.includes('workerHistory.events'),'Superadmin persistent worker monitoring UI'],
 [probe.includes('P126 persistence contract'),'executable persistence contract probe']
];
for(const [ok,label] of checks){assert.ok(ok,label);console.log(`PASS ${label}`)}
console.log(`P126 source integration: ${checks.length}/${checks.length} PASS`);

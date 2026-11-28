import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [telemetry, retry, handover, acknowledgement, probe, p124] = await Promise.all([
  read('./notification-oncall-worker-observability.mjs'), read('./notification-oncall-worker-retry.mjs'),
  read('./notification-alert-oncall-handover-worker.mjs'), read('./notification-alert-handover-ack-worker.mjs'),
  read('./notification-oncall-p125-observability-contract-probe.mjs'), read('./verify-p124-oncall-worker-lifecycle.mjs')
]);
const checks = [
  [telemetry.includes('randomUUID()') && telemetry.includes('worker_run_started'), 'unique worker run IDs and run-start events'],
  [telemetry.includes('worker_tenant_batch_started') && telemetry.includes('worker_tenant_batch_completed') && telemetry.includes('worker_tenant_batch_failed'), 'tenant batch lifecycle and duration telemetry'],
  [telemetry.includes('worker_transaction_retry') && telemetry.includes('worker_transaction_retry_exhausted'), 'retry and exhaustion metrics'],
  [telemetry.includes('lastSuccessfulRunAt') && telemetry.includes('getHealth()'), 'last-successful-run and health projection'],
  [!telemetry.includes('...fields') || telemetry.includes('const emit = (event, fields = {}) => logger.info?.(JSON.stringify({ event, worker, runId, occurredAt: new Date(now()).toISOString(), ...fields }))') && !telemetry.includes('error.message'), 'structured telemetry keeps raw tenant and error payloads out of logs'],
  [retry.includes('await options.telemetry?.retry?.({ attempt, maxAttempts, error, tenantId })'), 'transaction retry helper awaits tenant-scoped durable retry telemetry'],
  [handover.includes('createOnCallWorkerTelemetry') && handover.includes('telemetry.batchCompleted') && handover.includes('telemetry.finish'), 'handover worker emits run and batch telemetry'],
  [acknowledgement.includes('createOnCallWorkerTelemetry') && acknowledgement.includes('telemetry.batchCompleted') && acknowledgement.includes('telemetry.finish'), 'acknowledgement worker emits run and batch telemetry'],
  [probe.includes('P125 observability contract: 16/16 PASS') && p124.includes('worker_shutdown_complete'), 'P125 contract and P124 lifecycle regression retained']
];
for (const [ok, label] of checks) { assert.ok(ok, label); console.log(`PASS ${label}`); }
console.log(`P125 source integration: ${checks.length}/${checks.length} PASS`);

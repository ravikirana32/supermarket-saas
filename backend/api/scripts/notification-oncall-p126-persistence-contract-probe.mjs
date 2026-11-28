import assert from 'node:assert/strict';
import { createOnCallWorkerTelemetry } from './notification-oncall-worker-observability.mjs';

const calls=[]; const logs=[];
const pool={
  async query(sql,values){calls.push({kind:'pool',sql,values});return {rowCount:1,rows:[]};},
  async connect(){return {async query(sql,values){calls.push({kind:'client',sql,values});return {rowCount:1,rows:[]};},release(){calls.push({kind:'release'});}}}
};
const telemetry=createOnCallWorkerTelemetry({workerName:'p126-contract',pool,logger:{info:v=>logs.push(JSON.parse(v)),warn:v=>logs.push(JSON.parse(v))}});
await telemetry.start();
await telemetry.batchStarted('11111111-1111-4111-8111-111111111111');
await telemetry.batchCompleted('11111111-1111-4111-8111-111111111111',42);
await telemetry.retry({tenantId:'11111111-1111-4111-8111-111111111111',attempt:1,maxAttempts:3,error:Object.assign(new Error('secret SQL'),{code:'40P01'})});
const summary=await telemetry.finish({outcome:'succeeded',stats:{handedOver:1}});
assert.ok(calls.some(c=>c.sql?.includes('INSERT INTO identity.notification_oncall_worker_runs')));
assert.ok(calls.some(c=>c.sql?.includes('INSERT INTO identity.notification_oncall_worker_batches')));
assert.ok(calls.some(c=>c.sql?.includes("set_config('app.tenant_id'")));
assert.ok(calls.some(c=>c.sql?.includes("status='succeeded'")));
assert.ok(calls.some(c=>c.sql?.includes('INSERT INTO identity.notification_oncall_worker_events')));
assert.ok(calls.some(c=>c.sql==='COMMIT'));
assert.ok(calls.some(c=>c.sql==='ROLLBACK')===false);
assert.equal(summary.outcome,'succeeded');
assert.equal(summary.metrics.tenantBatchesSucceeded,1);
assert.ok(!JSON.stringify(logs).includes('11111111-1111-4111-8111-111111111111'));
assert.ok(!JSON.stringify(logs).includes('secret SQL'));
console.log('P126 persistence contract: 10/10 PASS');

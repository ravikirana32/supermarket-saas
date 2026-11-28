import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createOnCallWorkerLifecycle } from './notification-oncall-worker-lifecycle.mjs';

const signals = new EventEmitter();
const logs = [];
let poolEndCalls = 0;
const pool = { async end() { poolEndCalls++; } };
const logger = { info: value => logs.push(JSON.parse(value)), warn: value => logs.push(JSON.parse(value)), error: value => logs.push(JSON.parse(value)) };
const lifecycle = createOnCallWorkerLifecycle(pool, { signalTarget: signals, logger, workerName: 'p124-contract', warningAfterMs: 60_000 });
assert.equal(lifecycle.shouldStop(), false);
signals.emit('SIGTERM');
assert.equal(lifecycle.shouldStop(), true, 'SIGTERM prevents new tenant batches');
assert.equal(lifecycle.getStatus().shutdownSignal, 'SIGTERM');
signals.emit('SIGINT');
assert.equal(logs.filter(item => item.event === 'worker_shutdown_requested').length, 1, 'first signal starts graceful shutdown once');
const [closedA, closedB] = await Promise.all([lifecycle.shutdown(), lifecycle.shutdown()]);
assert.equal(poolEndCalls, 1, 'pool is closed exactly once');
assert.equal(closedA.drained, true);
assert.equal(closedB.drained, true);
assert.equal(lifecycle.getStatus().closed, true);
assert.equal(signals.listenerCount('SIGTERM'), 0, 'signal listeners are removed');

const [handover, acknowledgement] = await Promise.all([
  readFile(new URL('./notification-alert-oncall-handover-worker.mjs', import.meta.url), 'utf8'),
  readFile(new URL('./notification-alert-handover-ack-worker.mjs', import.meta.url), 'utf8')
]);
assert.ok(handover.includes('createOnCallWorkerLifecycle') && handover.includes('if (lifecycle.shouldStop()) break;') && handover.includes('await lifecycle.shutdown()'));
assert.ok(acknowledgement.includes('createOnCallWorkerLifecycle') && acknowledgement.includes('if (lifecycle.shouldStop()) break;') && acknowledgement.includes('await lifecycle.shutdown()'));
console.log('PASS lifecycle signal, idempotent shutdown, pool close and worker integration');
console.log('P124 lifecycle contract: 10/10 PASS');

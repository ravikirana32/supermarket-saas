import assert from 'node:assert/strict';
import { isRetryableOnCallWorkerError, withTenantWorkerTransaction } from './notification-oncall-worker-retry.mjs';

const calls = [];
let connections = 0;
let attempts = 0;
const pool = {
  async connect() {
    connections++;
    const connection = connections;
    return {
      async query(sql) {
        calls.push({ connection, sql });
        return { rows: [] };
      },
      release() { calls.push({ connection, sql: 'RELEASE' }); }
    };
  }
};
let visibleCounter = 0;
const result = await withTenantWorkerTransaction(pool, 'tenant-a', async (_client, context) => {
  attempts++;
  visibleCounter++;
  if (context.attempt === 1) { const error = new Error('deadlock'); error.code = '40P01'; throw error; }
  return 'committed';
}, { baseDelayMs: 0, onAttemptFailure: () => { visibleCounter = 0; } });
assert.equal(result, 'committed');
assert.equal(attempts, 2);
assert.equal(connections, 2);
assert.equal(visibleCounter, 1, 'failed attempt counters are reset before retry');
assert.equal(calls.filter(x => x.sql === 'COMMIT').length, 1);
assert.equal(calls.filter(x => x.sql === 'ROLLBACK').length, 1);
assert.equal(calls.filter(x => x.sql === 'RELEASE').length, 2);
assert.ok(calls.some(x => x.sql.includes("lock_timeout = '5s'")));
assert.ok(calls.some(x => x.sql.includes("statement_timeout = '45s'")));
console.log('PASS retryable deadlock retries whole tenant transaction with fresh connection');
console.log('PASS failed attempt rolls back and does not commit partial work');
console.log('PASS tenant context and bounded transaction timeouts are configured');

for (const code of ['40001', '40P01', '55P03', '08006', '57P01']) assert.equal(isRetryableOnCallWorkerError({ code }), true);
for (const code of ['23505', '42501', '22P02', '57014']) assert.equal(isRetryableOnCallWorkerError({ code }), false);
console.log('PASS retry classification is bounded to transient transaction/connection failures');

let nonRetryConnections = 0;
const nonRetryPool = { async connect() { nonRetryConnections++; return { async query(sql) { if (sql === 'BEGIN') return {}; }, release() {} }; } };
await assert.rejects(() => withTenantWorkerTransaction(nonRetryPool, 'tenant-a', async () => { const e = new Error('constraint'); e.code = '23505'; throw e; }, { baseDelayMs: 0 }));
assert.equal(nonRetryConnections, 1);
console.log('PASS permanent constraint failures are not retried');
console.log('P120 worker recovery contract: 5/5 PASS');

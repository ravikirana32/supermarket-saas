import assert from 'node:assert/strict';
import pg from 'pg';
import { withTenantWorkerTransaction } from './notification-oncall-worker-retry.mjs';

// Safety: this probe only runs when an operator explicitly supplies a dedicated
// test database URL. It uses advisory locks only and never touches application rows.
if (process.env.P121_ALLOW_DATABASE_FAULT_TESTS !== 'true') {
  throw new Error('Set P121_ALLOW_DATABASE_FAULT_TESTS=true to opt in to database fault injection');
}
const databaseUrl = process.env.P121_TEST_DATABASE_URL;
if (!databaseUrl) throw new Error('P121_TEST_DATABASE_URL is required (dedicated disposable/test database only)');

const { Pool } = pg;
const pool = new Pool({
  connectionString: databaseUrl,
  max: 4,
  connectionTimeoutMillis: 5000,
  statement_timeout: 10000,
  ssl: process.env.P121_TEST_DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined
});
const holder = await pool.connect();
const lockKey = (BigInt(Date.now()) * 100000n + BigInt(process.pid)).toString();
let holderOwnsLock = false;
let attempts = 0;
try {
  await holder.query('SELECT pg_advisory_lock($1::bigint)', [lockKey]);
  holderOwnsLock = true;

  const result = await withTenantWorkerTransaction(pool, 'p121-fault-probe-tenant', async (client, context) => {
    attempts++;
    if (context.attempt === 1) {
      // Override the production 5s bound only within this isolated test transaction
      // so the lock-timeout SQLSTATE is deterministic and quick to exercise.
      await client.query("SET LOCAL lock_timeout = '100ms'");
      await client.query('SELECT pg_advisory_xact_lock($1::bigint)', [lockKey]);
      throw new Error('Expected the first attempt to time out while acquiring the held advisory lock');
    }
    await client.query('SELECT pg_advisory_xact_lock($1::bigint)', [lockKey]);
    return 'recovered';
  }, {
    maxAttempts: 3,
    baseDelayMs: 0,
    onAttemptFailure: async (error, attempt) => {
      assert.equal(error.code, '55P03', 'first attempt must fail with PostgreSQL lock_not_available');
      assert.equal(attempt, 1);
      if (holderOwnsLock) {
        await holder.query('SELECT pg_advisory_unlock($1::bigint)', [lockKey]);
        holderOwnsLock = false;
      }
    }
  });

  assert.equal(result, 'recovered');
  assert.equal(attempts, 2, 'worker transaction must retry exactly once after lock timeout');
  console.log('PASS PostgreSQL lock_timeout (55P03) is surfaced from a real database lock conflict');
  console.log('PASS retry obtains a fresh transaction and succeeds after the conflicting lock is released');
  console.log('PASS fault probe uses advisory locks only and does not modify application tables');
  console.log('P121 PostgreSQL fault-injection probe: 3/3 PASS');
} finally {
  if (holderOwnsLock) {
    try { await holder.query('SELECT pg_advisory_unlock($1::bigint)', [lockKey]); } catch {}
  }
  holder.release();
  await pool.end();
}

import assert from 'node:assert/strict';
import pg from 'pg';
import { withTenantWorkerTransaction } from './notification-oncall-worker-retry.mjs';

// P122 runs only against an explicitly designated disposable PostgreSQL database.
// The only persistent objects are a uniquely named temporary schema/table, removed
// in finally. No application tables, rows, or tenant data are read or modified.
if (process.env.P122_ALLOW_DATABASE_FAULT_TESTS !== 'true') {
  throw new Error('Set P122_ALLOW_DATABASE_FAULT_TESTS=true to opt in to P122 PostgreSQL fault tests');
}
const databaseUrl = process.env.P122_TEST_DATABASE_URL;
if (!databaseUrl) throw new Error('P122_TEST_DATABASE_URL is required (dedicated disposable/test database only)');

const { Pool } = pg;
const pool = new Pool({
  connectionString: databaseUrl,
  max: 6,
  connectionTimeoutMillis: 5000,
  statement_timeout: 10000,
  ssl: process.env.P122_TEST_DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined
});
const admin = await pool.connect();
const schema = `p122_fault_${process.pid}_${Date.now()}`.replace(/[^a-zA-Z0-9_]/g, '_');
const quoteIdentifier = value => `"${String(value).replaceAll('"', '""')}"`;
const keyBase = BigInt(Date.now()) * 1000000n + BigInt(process.pid);
let checks = 0;
const pass = message => { checks++; console.log(`PASS ${message}`); };

try {
  // 1. Real two-session deadlock (40P01), followed by a fresh worker transaction.
  const a = await pool.connect();
  const b = await pool.connect();
  const lockA = keyBase + 101n;
  const lockB = keyBase + 202n;
  let bWait;
  try {
    await a.query('BEGIN');
    await b.query('BEGIN');
    await a.query("SET LOCAL deadlock_timeout = '100ms'");
    await b.query("SET LOCAL deadlock_timeout = '100ms'");
    await a.query('SELECT pg_advisory_xact_lock($1::bigint)', [lockA.toString()]);
    await b.query('SELECT pg_advisory_xact_lock($1::bigint)', [lockB.toString()]);
    bWait = b.query('SELECT pg_advisory_xact_lock($1::bigint)', [lockA.toString()]).then(
      () => ({ ok: true }), error => ({ ok: false, error })
    );
    await new Promise(resolve => setTimeout(resolve, 150));
    let aResult;
    try {
      await a.query('SELECT pg_advisory_xact_lock($1::bigint)', [lockB.toString()]);
      aResult = { ok: true };
    } catch (error) {
      aResult = { ok: false, error };
    }
    const bResult = await bWait;
    const deadlockError = [aResult, bResult].find(result => !result.ok)?.error;
    assert.equal(deadlockError?.code, '40P01', 'two-session lock cycle must produce PostgreSQL deadlock_detected');
    pass('two-session advisory-lock cycle produces real PostgreSQL 40P01 deadlock');
  } finally {
    try { await a.query('ROLLBACK'); } catch {}
    try { await b.query('ROLLBACK'); } catch {}
    a.release();
    b.release();
  }
  const deadlockRecovery = await withTenantWorkerTransaction(pool, 'p122-deadlock-recovery', async client => {
    const result = await client.query('SELECT 1::int AS recovered');
    return result.rows[0].recovered;
  }, { maxAttempts: 2, baseDelayMs: 0 });
  assert.equal(deadlockRecovery, 1);
  pass('worker transaction opens and commits cleanly after deadlock rollback');

  // 2. Real SSI write-skew conflict (40001) in an isolated schema.
  await admin.query(`CREATE SCHEMA ${quoteIdentifier(schema)}`);
  await admin.query(`CREATE TABLE ${quoteIdentifier(schema)}.guard (id integer PRIMARY KEY, active boolean NOT NULL)`);
  await admin.query(`INSERT INTO ${quoteIdentifier(schema)}.guard (id, active) VALUES (1, true), (2, true)`);
  const s1 = await pool.connect();
  const s2 = await pool.connect();
  try {
    await s1.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    await s2.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    const readSql = `SELECT count(*)::int AS active_count FROM ${quoteIdentifier(schema)}.guard WHERE active = true`;
    const [r1, r2] = await Promise.all([s1.query(readSql), s2.query(readSql)]);
    assert.equal(r1.rows[0].active_count, 2);
    assert.equal(r2.rows[0].active_count, 2);
    await s1.query(`UPDATE ${quoteIdentifier(schema)}.guard SET active = false WHERE id = 1`);
    await s2.query(`UPDATE ${quoteIdentifier(schema)}.guard SET active = false WHERE id = 2`);
    let commit1;
    try { await s1.query('COMMIT'); commit1 = { ok: true }; }
    catch (error) { commit1 = { ok: false, error }; }
    let commit2;
    try { await s2.query('COMMIT'); commit2 = { ok: true }; }
    catch (error) { commit2 = { ok: false, error }; }
    const serializationError = [commit1, commit2].find(result => !result.ok)?.error;
    assert.equal(serializationError?.code, '40001', 'serializable write skew must abort one transaction');
    assert.equal([commit1, commit2].filter(result => result.ok).length, 1, 'exactly one serializable transaction commits');
    pass('serializable write-skew conflict produces real PostgreSQL 40001 and prevents both writes committing');
  } finally {
    try { await s1.query('ROLLBACK'); } catch {}
    try { await s2.query('ROLLBACK'); } catch {}
    s1.release();
    s2.release();
  }

  // 3. Terminate a worker backend, verify retry uses a new backend PID.
  let firstPid;
  const seenPids = [];
  const connectionRecovery = await withTenantWorkerTransaction(pool, 'p122-connection-recovery', async (client, context) => {
    const pidResult = await client.query('SELECT pg_backend_pid()::int AS pid');
    const pid = pidResult.rows[0].pid;
    seenPids.push(pid);
    if (context.attempt === 1) {
      firstPid = pid;
      const terminated = await admin.query('SELECT pg_terminate_backend($1::int) AS terminated', [pid]);
      assert.equal(terminated.rows[0].terminated, true, 'test role must be allowed to terminate its own worker backend');
      await client.query('SELECT pg_sleep(0.1)');
      throw new Error('expected terminated backend to reject the in-flight query');
    }
    return pid;
  }, {
    maxAttempts: 2,
    baseDelayMs: 0,
    onAttemptFailure: error => {
      assert.ok(error.code?.startsWith('08') || error.code === '57P01', `expected connection SQLSTATE, received ${error.code}`);
    }
  });
  assert.equal(seenPids.length, 2);
  assert.notEqual(connectionRecovery, firstPid, 'retry must use a new PostgreSQL backend');
  pass('terminated worker connection is discarded and bounded retry uses a fresh backend');

  const remaining = await admin.query(`SELECT count(*)::int AS count FROM ${quoteIdentifier(schema)}.guard`);
  assert.equal(remaining.rows[0].count, 2, 'isolated fixture rows remain bounded to the temporary test schema');
  pass('fault scenarios remain isolated to the disposable P122 schema and advisory locks');
  console.log(`P122 PostgreSQL recovery probe: ${checks}/${checks} PASS`);
} finally {
  try { await admin.query(`DROP SCHEMA IF EXISTS ${quoteIdentifier(schema)} CASCADE`); } catch {}
  admin.release();
  await pool.end();
}

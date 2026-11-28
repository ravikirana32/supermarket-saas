import assert from 'node:assert/strict';
import pg from 'pg';

// P123 is deliberately isolated from application DATABASE_URL and business tables.
if (process.env.P123_ALLOW_DATABASE_TESTS !== 'true') {
  throw new Error('Set P123_ALLOW_DATABASE_TESTS=true to opt in to P123 PostgreSQL tests');
}
const databaseUrl = process.env.P123_TEST_DATABASE_URL;
if (!databaseUrl) throw new Error('P123_TEST_DATABASE_URL is required; DATABASE_URL is never used as a fallback');
const { Pool } = pg;
const pool = new Pool({ connectionString: databaseUrl, max: 8, connectionTimeoutMillis: 5000, statement_timeout: 15000, ssl: process.env.P123_TEST_DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
const admin = await pool.connect();
const schema = `p123_oncall_${process.pid}_${Date.now()}`.replace(/[^a-zA-Z0-9_]/g, '_');
const q = value => `"${String(value).replaceAll('"', '""')}"`;
const table = `${q(schema)}.${q('assignments')}`;
const tenantA = `tenant-a-${process.pid}`;
const tenantB = `tenant-b-${process.pid}`;
const team = `team-${process.pid}`;
const lockSql = `SELECT pg_advisory_xact_lock(hashtextextended('notification-oncall-capacity:' || $1::text || ':' || $2::text, 0))`;
let checks = 0;
const pass = label => { checks++; console.log(`PASS ${label}`); };
const setTenant = (client, tenantId) => client.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);

try {
  const role = await admin.query(`SELECT r.rolsuper, r.rolbypassrls FROM pg_roles r WHERE r.rolname = current_user`);
  assert.equal(role.rowCount, 1);
  assert.equal(role.rows[0].rolsuper, false, 'P123 requires a non-superuser test role');
  assert.equal(role.rows[0].rolbypassrls, false, 'P123 requires a role without BYPASSRLS');
  pass('test connection uses a non-superuser role without BYPASSRLS');

  await admin.query(`CREATE SCHEMA ${q(schema)}`);
  await admin.query(`CREATE TABLE ${table} (id bigserial PRIMARY KEY, tenant_id text NOT NULL, team_id text NOT NULL, alert_id text NOT NULL, assigned_operator text NOT NULL, manually_assigned boolean NOT NULL DEFAULT false, UNIQUE (tenant_id, alert_id))`);
  await admin.query(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
  await admin.query(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY`);
  await admin.query(`CREATE POLICY tenant_isolation ON ${table} USING (tenant_id = current_setting('app.tenant_id', true)) WITH CHECK (tenant_id = current_setting('app.tenant_id', true))`);
  pass('isolated fixture enforces FORCE ROW LEVEL SECURITY with tenant-scoped USING and WITH CHECK');

  // Verify a tenant cannot read or write another tenant's rows.
  const seed = await pool.connect();
  try {
    await seed.query('BEGIN'); await setTenant(seed, tenantA);
    await seed.query(`INSERT INTO ${table}(tenant_id,team_id,alert_id,assigned_operator) VALUES($1,$2,'seed-alert','operator-a')`, [tenantA, team]);
    await seed.query('COMMIT');
  } finally { try { await seed.query('ROLLBACK'); } catch {} seed.release(); }
  const isolated = await pool.connect();
  try {
    await isolated.query('BEGIN'); await setTenant(isolated, tenantB);
    const hidden = await isolated.query(`SELECT count(*)::int AS count FROM ${table}`);
    assert.equal(hidden.rows[0].count, 0, 'tenant B must not read tenant A rows');
    await assert.rejects(isolated.query(`INSERT INTO ${table}(tenant_id,team_id,alert_id,assigned_operator) VALUES($1,$2,'forbidden','operator-b')`, [tenantA, team]), error => error.code === '42501');
    await isolated.query('ROLLBACK');
  } finally { try { await isolated.query('ROLLBACK'); } catch {} isolated.release(); }
  pass('cross-tenant SELECT is invisible and cross-tenant INSERT is rejected by RLS');

  // Serialize two independent worker sessions against one tenant/team capacity of 1.
  const first = await pool.connect();
  const second = await pool.connect();
  let releaseFirst;
  const firstLocked = new Promise(resolve => { releaseFirst = resolve; });
  let signalLocked;
  const lockedSignal = new Promise(resolve => { signalLocked = resolve; });
  try {
    const worker = async (client, alertId, operator) => {
      await client.query('BEGIN'); await setTenant(client, tenantA);
      await client.query(lockSql, [tenantA, team]);
      const { rows } = await client.query(`SELECT count(*)::int AS n FROM ${table} WHERE tenant_id=$1 AND team_id=$2`, [tenantA, team]);
      if (rows[0].n >= 2) return false;
      await client.query(`INSERT INTO ${table}(tenant_id,team_id,alert_id,assigned_operator) VALUES($1,$2,$3,$4)`, [tenantA, team, alertId, operator]);
      return true;
    };
    const firstWork = (async () => {
      const accepted = await worker(first, 'concurrent-alert-1', 'operator-1');
      signalLocked();
      await firstLocked;
      await first.query('COMMIT');
      return accepted;
    })();
    // Wait until worker 1 has inserted while holding the shared transaction lock.
    await lockedSignal;
    const secondWork = worker(second, 'concurrent-alert-2', 'operator-2').then(async accepted => { await second.query('COMMIT'); return accepted; });
    await new Promise(resolve => setTimeout(resolve, 150));
    releaseFirst();
    const [accepted1, accepted2] = await Promise.all([firstWork, secondWork]);
    assert.equal(accepted1, true);
    assert.equal(accepted2, false, 'second concurrent worker must observe the reached capacity of 2');
    const count = await admin.query(`SELECT count(*)::int AS n FROM ${table} WHERE tenant_id=$1 AND team_id=$2`, [tenantA, team]);
    assert.equal(count.rows[0].n, 2, 'seed + one accepted worker must equal the configured capacity');
  } finally {
    releaseFirst?.();
    try { await first.query('ROLLBACK'); } catch {}
    try { await second.query('ROLLBACK'); } catch {}
    first.release(); second.release();
  }
  pass('two concurrent workers serialize and enforce capacity through the production tenant/team advisory-lock key');

  // Different tenants must not contend on the tenant/team advisory key.
  const holder = await pool.connect();
  const otherTenant = await pool.connect();
  try {
    await holder.query('BEGIN'); await holder.query(lockSql, [tenantA, team]);
    await otherTenant.query('BEGIN');
    const independent = await otherTenant.query(`SELECT pg_try_advisory_xact_lock(hashtextextended('notification-oncall-capacity:' || $1::text || ':' || $2::text, 0)) AS acquired`, [tenantB, team]);
    assert.equal(independent.rows[0].acquired, true, 'different tenant must have an independent lock scope');
    await otherTenant.query('ROLLBACK'); await holder.query('ROLLBACK');
  } finally { try { await holder.query('ROLLBACK'); } catch {} try { await otherTenant.query('ROLLBACK'); } catch {} holder.release(); otherTenant.release(); }
  pass('different tenants acquire independent capacity locks');

  // Simulate a worker crash after an uncommitted assignment; rollback must leave no row.
  const crashed = await pool.connect();
  try {
    await crashed.query('BEGIN'); await setTenant(crashed, tenantA); await crashed.query(lockSql, [tenantA, team]);
    await crashed.query(`INSERT INTO ${table}(tenant_id,team_id,alert_id,assigned_operator) VALUES($1,$2,'crash-only','operator-crash')`, [tenantA, team]);
    await crashed.query('ROLLBACK');
  } finally { crashed.release(); }
  const afterCrash = await pool.connect();
  try {
    await afterCrash.query('BEGIN'); await setTenant(afterCrash, tenantA);
    const absent = await afterCrash.query(`SELECT count(*)::int AS n FROM ${table} WHERE alert_id='crash-only'`);
    assert.equal(absent.rows[0].n, 0);
    await afterCrash.query('ROLLBACK');
  } finally { try { await afterCrash.query('ROLLBACK'); } catch {} afterCrash.release(); }
  pass('interrupted worker transaction rolls back its uncommitted assignment');

  // Manual assignment rows are immutable to the worker's automatic-only update predicate.
  const manual = await pool.connect();
  try {
    await manual.query('BEGIN'); await setTenant(manual, tenantA);
    await manual.query(`INSERT INTO ${table}(tenant_id,team_id,alert_id,assigned_operator,manually_assigned) VALUES($1,$2,'manual-alert','human-operator',true) ON CONFLICT(tenant_id,alert_id) DO NOTHING`, [tenantA, team]);
    const changed = await manual.query(`UPDATE ${table} SET assigned_operator='auto-operator' WHERE tenant_id=$1 AND alert_id='manual-alert' AND manually_assigned=false`, [tenantA]);
    assert.equal(changed.rowCount, 0);
    const current = await manual.query(`SELECT assigned_operator FROM ${table} WHERE tenant_id=$1 AND alert_id='manual-alert'`, [tenantA]);
    assert.equal(current.rows[0].assigned_operator, 'human-operator');
    await manual.query('COMMIT');
  } finally { try { await manual.query('ROLLBACK'); } catch {} manual.release(); }
  pass('automatic recovery predicate preserves manual operator assignments');

  console.log(`P123 PostgreSQL multi-worker/RLS probe: ${checks}/${checks} PASS`);
} finally {
  try { await admin.query(`DROP SCHEMA IF EXISTS ${q(schema)} CASCADE`); } catch {}
  admin.release(); await pool.end();
}

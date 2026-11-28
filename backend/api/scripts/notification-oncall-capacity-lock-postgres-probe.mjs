import assert from 'node:assert/strict';
import pg from 'pg';

const { Pool } = pg;
const databaseUrl = process.env.DATABASE_URL;
const tenantId = process.env.P118_TEST_TENANT_ID;
const teamRoleId = process.env.P118_TEST_TEAM_ROLE_ID;
if (!databaseUrl) throw new Error('DATABASE_URL is required');
if (!tenantId || !teamRoleId) throw new Error('P118_TEST_TENANT_ID and P118_TEST_TEAM_ROLE_ID are required UUIDs');

const pool = new Pool({ connectionString: databaseUrl, max: 2, ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : undefined });
const keySql = `hashtextextended('notification-oncall-capacity:' || $1::text || ':' || $2::text, 0)`;
const first = await pool.connect();
const second = await pool.connect();
try {
  await first.query('BEGIN');
  await first.query(`SELECT pg_advisory_xact_lock(${keySql})`, [tenantId, teamRoleId]);
  const blocked = await second.query(`SELECT pg_try_advisory_xact_lock(${keySql}) AS acquired`, [tenantId, teamRoleId]);
  assert.equal(blocked.rows[0].acquired, false, 'second transaction must not enter the same tenant/team capacity critical section');
  console.log('PASS same tenant/team capacity lock excludes a concurrent transaction');

  await first.query('COMMIT');
  const released = await second.query(`SELECT pg_try_advisory_xact_lock(${keySql}) AS acquired`, [tenantId, teamRoleId]);
  assert.equal(released.rows[0].acquired, true, 'transaction-scoped lock must release on commit');
  console.log('PASS transaction completion releases the capacity lock');

  const otherTeam = await second.query(`SELECT pg_try_advisory_xact_lock(${keySql}) AS acquired`, [tenantId, '00000000-0000-0000-0000-000000000001']);
  assert.equal(otherTeam.rows[0].acquired, true, 'different team key must not be blocked by the prior team key');
  console.log('PASS distinct team capacity locks are independent');
  await second.query('ROLLBACK');
  console.log('P119 PostgreSQL capacity lock probe: 3/3 PASS');
} catch (error) {
  try { await first.query('ROLLBACK'); } catch {}
  try { await second.query('ROLLBACK'); } catch {}
  throw error;
} finally {
  first.release();
  second.release();
  await pool.end();
}

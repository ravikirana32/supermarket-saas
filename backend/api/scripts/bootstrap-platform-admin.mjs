import pg from 'pg';

const userId = process.env.BOOTSTRAP_SUPERADMIN_USER_ID;
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || !userId) {
  console.error('Set DATABASE_URL and BOOTSTRAP_SUPERADMIN_USER_ID.');
  process.exit(2);
}
if (!/^[0-9a-f-]{36}$/i.test(userId)) {
  console.error('BOOTSTRAP_SUPERADMIN_USER_ID must be a UUID.');
  process.exit(2);
}
const client = new pg.Client({ connectionString: databaseUrl });
await client.connect();
try {
  await client.query('BEGIN');
  await client.query("SELECT pg_advisory_xact_lock(hashtext('supermarket-saas-platform-admin-bootstrap'))");
  const existing = await client.query('SELECT id FROM platform.platform_roles LIMIT 1 FOR UPDATE');
  if (existing.rowCount) throw new Error('PLATFORM_ADMIN_ALREADY_BOOTSTRAPPED');
  const user = await client.query("SELECT id FROM identity.users WHERE id=$1 AND status='active' FOR UPDATE", [userId]);
  if (!user.rowCount) throw new Error('ACTIVE_BOOTSTRAP_USER_NOT_FOUND');
  const role = await client.query(
    `INSERT INTO identity.roles(code,name) VALUES('platform-superadmin','Platform Super Administrator')
     ON CONFLICT(code) DO UPDATE SET name=EXCLUDED.name RETURNING id`
  );
  await client.query(
    `INSERT INTO identity.role_permissions(role_id,permission_id)
     SELECT $1,id FROM identity.permissions WHERE code LIKE 'platform.%'
     ON CONFLICT(role_id,permission_id) DO NOTHING`, [role.rows[0].id]
  );
  await client.query('INSERT INTO platform.platform_roles(user_id,role_id) VALUES($1,$2)', [userId, role.rows[0].id]);
  await client.query('COMMIT');
  console.log(`Platform administrator bootstrapped for user ${userId}. Remove bootstrap credentials from the environment.`);
} catch (error) {
  await client.query('ROLLBACK');
  console.error(error instanceof Error ? error.message : 'BOOTSTRAP_FAILED');
  process.exitCode = 1;
} finally {
  await client.end();
}

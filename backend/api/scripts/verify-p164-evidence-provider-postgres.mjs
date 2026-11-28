import { spawnSync } from 'node:child_process';

const raw = process.env.DATABASE_URL;
if (!raw) throw new Error('DATABASE_URL is required; use a dedicated disposable PostgreSQL database');
const url = new URL(raw);
if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('DATABASE_URL must use postgres:// or postgresql://');
const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
if (!/(^|[_-])(test|testing|integration|disposable|sandbox|ci)([_-]|$)/i.test(database)) {
  throw new Error('Refusing database not clearly marked test/integration/disposable/sandbox/ci; production and ambiguous databases are blocked');
}
const env = { ...process.env, PGPASSWORD: decodeURIComponent(url.password), ...(url.searchParams.get('sslmode') ? { PGSSLMODE: url.searchParams.get('sslmode') } : {}) };
const args = ['--no-psqlrc', '--set', 'ON_ERROR_STOP=1', '--host', url.hostname, '--port', url.port || '5432', '--username', decodeURIComponent(url.username), '--dbname', database, '--tuples-only', '--no-align'];
const sql = `WITH required_migrations(name) AS (VALUES
 ('202611270124-gr7-evidence-provider-durable-governance.sql'),
 ('202611270125-gr7-evidence-provider-governance-operations.sql'),
 ('202611270126-gr7-evidence-provider-platform-role-provisioning.sql')
), required_tables(name) AS (VALUES
 ('evidence_provider_governance'),('evidence_provider_approvals'),
 ('evidence_provider_governance_events'),('evidence_provider_credential_rotations')
), required_permissions(code) AS (VALUES
 ('platform.evidence_provider.governance.read'),('platform.evidence_provider.governance.manage'),
 ('platform.evidence_provider.governance.approve'),('platform.evidence_provider.governance.revoke')
), checks AS (
 SELECT 'database_name_is_test_scoped' AS check_name, current_database() ~* '(^|[_-])(test|testing|integration|disposable|sandbox|ci)([_-]|$)' AS passed
 UNION ALL SELECT 'P124_migration_recorded', EXISTS(SELECT 1 FROM public.schema_migrations WHERE migration_name=(SELECT name FROM required_migrations LIMIT 1))
 UNION ALL SELECT 'P125_migration_recorded', EXISTS(SELECT 1 FROM public.schema_migrations WHERE migration_name=(SELECT name FROM required_migrations OFFSET 1 LIMIT 1))
 UNION ALL SELECT 'P126_migration_recorded', EXISTS(SELECT 1 FROM public.schema_migrations WHERE migration_name=(SELECT name FROM required_migrations OFFSET 2 LIMIT 1))
 UNION ALL SELECT 'all_governance_tables_present', (SELECT count(*)=4 FROM required_tables t JOIN information_schema.tables i ON i.table_schema='public' AND i.table_name=t.name)
 UNION ALL SELECT 'audit_immutability_trigger_enabled', EXISTS(SELECT 1 FROM pg_trigger WHERE tgname='trg_evidence_provider_events_immutable' AND NOT tgisinternal AND tgenabled <> 'D')
 UNION ALL SELECT 'rotation_history_unique_version', EXISTS(SELECT 1 FROM pg_indexes WHERE schemaname='public' AND indexname='idx_evidence_provider_rotation_history')
 UNION ALL SELECT 'both_platform_roles_provisioned', (SELECT count(DISTINCT code)=2 FROM identity.roles WHERE code IN ('platform_security','platform_operations'))
 UNION ALL SELECT 'all_four_permissions_provisioned', (SELECT count(DISTINCT code)=4 FROM identity.permissions p JOIN required_permissions r USING(code))
 UNION ALL SELECT 'all_permissions_granted_to_both_roles', (SELECT count(DISTINCT r.code || ':' || p.code)=8 FROM identity.roles r CROSS JOIN identity.permissions p JOIN identity.role_permissions rp ON rp.role_id=r.id AND rp.permission_id=p.id WHERE r.code IN ('platform_security','platform_operations') AND p.code IN (SELECT code FROM required_permissions))
 UNION ALL SELECT 'production_activation_flag_not_persisted_as_enabled', NOT EXISTS(SELECT 1 FROM public.evidence_provider_governance WHERE dossier->>'productionEnabled'='true')
)
SELECT check_name || '=' || CASE WHEN passed THEN 'PASS' ELSE 'FAIL' END FROM checks ORDER BY check_name;`;
const result = spawnSync('psql', args, { input: sql, encoding: 'utf8', env, timeout: 30_000, maxBuffer: 1024 * 1024 });
if (result.error) throw new Error(`PostgreSQL probe unavailable: ${result.error.message}`);
if (result.status !== 0) throw new Error((result.stderr || result.stdout || `psql exited ${result.status}`).trim());
const lines = result.stdout.trim().split('\n').filter(Boolean);
for (const line of lines) console.log(line);
const failed = lines.filter(line => line.endsWith('=FAIL'));
console.log(`P164 PostgreSQL governance probe: ${lines.length - failed.length}/${lines.length} PASS`);
if (failed.length) process.exitCode = 1;

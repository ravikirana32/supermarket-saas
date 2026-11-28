import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');
const url = new URL(databaseUrl);
if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('DATABASE_URL must use postgres:// or postgresql://');
const pgEnv = { ...process.env, PGPASSWORD: decodeURIComponent(url.password), ...(url.searchParams.get('sslmode') ? { PGSSLMODE: url.searchParams.get('sslmode') } : {}) };
const pgArgs = ['--no-psqlrc', '--set', 'ON_ERROR_STOP=1', '--host', url.hostname, '--port', url.port || '5432', '--username', decodeURIComponent(url.username), '--dbname', decodeURIComponent(url.pathname.slice(1))];
function psql(sql, extra = []) {
  const result = spawnSync('psql', [...pgArgs, ...extra], { input: sql, encoding: 'utf8', env: pgEnv, maxBuffer: 8 * 1024 * 1024 });
  if (result.error) throw new Error(`Unable to execute psql: ${result.error.message}`);
  if (result.status !== 0) throw new Error((result.stderr || result.stdout || `psql exited ${result.status}`).trim());
  return result.stdout.trim();
}

psql(`CREATE TABLE IF NOT EXISTS public.schema_migrations (
  migration_name text PRIMARY KEY,
  checksum_sha256 char(64) NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);`);
const appliedRows = psql("SELECT migration_name || E'\\t' || checksum_sha256 FROM public.schema_migrations ORDER BY migration_name;", ['--tuples-only', '--no-align']);
const applied = new Map(appliedRows ? appliedRows.split('\n').map(line => { const [name, hash] = line.split('\t'); return [name.trim(), hash.trim()]; }) : []);
const directory = join(process.cwd(), 'database', 'migrations');
const names = (await readdir(directory)).filter(name => /^\d{12}-[a-z0-9-]+\.sql$/.test(name)).sort();
if (!names.length) throw new Error('No ordered migrations found');
const expected = new Map();
for (const name of names) {
  const source = (await readFile(join(directory, name), 'utf8')).trim();
  if (!source.startsWith('BEGIN;') || !source.endsWith('COMMIT;')) throw new Error(`${name} must be transaction-wrapped`);
  expected.set(name, createHash('sha256').update(source).digest('hex'));
}
const missing = [...expected.keys()].filter(name => !applied.has(name));
const unknown = [...applied.keys()].filter(name => !expected.has(name));
const changed = [...expected].filter(([name, hash]) => applied.has(name) && applied.get(name) !== hash).map(([name]) => name);
const lines = psql(`SELECT 'postgres_version=' || current_setting('server_version');
SELECT 'migration_count=' || count(*) FROM public.schema_migrations;
SELECT 'schema_count=' || count(*) FROM information_schema.schemata WHERE schema_name NOT IN ('information_schema','pg_catalog','pg_toast');
SELECT 'rls_enabled_tables=' || count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind='r' AND c.relrowsecurity;
SELECT 'rls_forced_tables=' || count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind='r' AND c.relforcerowsecurity;
SELECT 'postgis_available=' || EXISTS (SELECT 1 FROM pg_extension WHERE extname='postgis');
SELECT 'uuid_generation=' || (to_regprocedure('gen_random_uuid()') IS NOT NULL);`, ['--tuples-only', '--no-align']).split('\n').map(x=>x.trim()).filter(Boolean);
for (const line of lines) console.log(line);
console.log(`migration_files=${expected.size}`);
console.log(`migration_missing=${missing.length}`);
console.log(`migration_unknown=${unknown.length}`);
console.log(`migration_checksum_mismatch=${changed.length}`);
if (missing.length) for (const name of missing) console.error(`MISSING ${name}`);
if (unknown.length) for (const name of unknown) console.error(`UNKNOWN ${name}`);
if (changed.length) for (const name of changed) console.error(`CHECKSUM_MISMATCH ${name}`);
const values = Object.fromEntries(lines.map(line => { const i=line.indexOf('='); return [line.slice(0,i),line.slice(i+1)]; }));
const failures=[];
if (missing.length || unknown.length || changed.length) failures.push('migration ledger does not exactly match the repository migration set and checksums');
if (Number(values.migration_count) !== expected.size) failures.push(`expected ${expected.size} recorded migrations, found ${values.migration_count}`);
if (Number(values.schema_count) < 10) failures.push(`expected at least 10 application schemas, found ${values.schema_count}`);
if (values.uuid_generation !== 't') failures.push('gen_random_uuid() is unavailable');
if (values.postgis_available !== 't') console.warn('WARN PostGIS extension is not installed; current migrations do not declare spatial columns, so install it only where geo features require it.');
if (failures.length) { for (const failure of failures) console.error(`FAIL ${failure}`); process.exitCode=1; }
else console.log('PASS database structural and exact migration-ledger checks (not a substitute for RLS/constraint integration tests)');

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
const appliedRows = psql('SELECT migration_name || E\'\\t\' || checksum_sha256 FROM public.schema_migrations ORDER BY migration_name;', ['--tuples-only', '--no-align']);
const applied = new Map(appliedRows ? appliedRows.split('\n').map(line => { const [name, hash] = line.split('\t'); return [name.trim(), hash.trim()]; }) : []);
const directory = join(process.cwd(), 'database', 'migrations');
const names = (await readdir(directory)).filter(name => /^\d{12}-[a-z0-9-]+\.sql$/.test(name)).sort();
if (!names.length) throw new Error('No ordered migrations found');
let count = 0;
for (const name of names) {
  const source = (await readFile(join(directory, name), 'utf8')).trim();
  if (!source.startsWith('BEGIN;') || !source.endsWith('COMMIT;')) throw new Error(`${name} must be transaction-wrapped`);
  const checksum = createHash('sha256').update(source).digest('hex');
  if (applied.has(name)) {
    if (applied.get(name) !== checksum) throw new Error(`${name} checksum changed after application; create a new forward migration`);
    continue;
  }
  const body = source.replace(/COMMIT;\s*$/, '').trimEnd();
  const safeName = name.replaceAll("'", "''");
  const sql = `${body}\nINSERT INTO public.schema_migrations (migration_name, checksum_sha256) VALUES ('${safeName}', '${checksum}');\nCOMMIT;\n`;
  psql(sql);
  console.log(`APPLIED ${name}`);
  count++;
}
console.log(`PASS migrations: ${count} applied, ${names.length - count} already current, ${names.length} total`);

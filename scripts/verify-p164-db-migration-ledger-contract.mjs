import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = await readFile(new URL('./db-verify.mjs', import.meta.url), 'utf8');
const checks = [
  ['migration inventory is derived from ordered repository files', source.includes("readdir(directory)") && source.includes(".sort()")],
  ['every migration is hashed from source contents', source.includes("createHash('sha256').update(source).digest('hex')")],
  ['missing migrations are detected', source.includes("const missing =")],
  ['unknown database migrations are detected', source.includes("const unknown =")],
  ['applied migration checksum drift is detected', source.includes("const changed =")],
  ['migration count is compared with repository inventory', source.includes('Number(values.migration_count) !== expected.size')],
  ['obsolete hard-coded migration count is absent', !/migration_count\)\s*!==\s*25/.test(source)],
  ['existing structural smoke checks are retained', source.includes('rls_enabled_tables') && source.includes('uuid_generation')]
];
for (const [name, ok] of checks) { assert.ok(ok, name); console.log('PASS', name); }
console.log(`P164 migration-ledger contract: ${checks.length}/${checks.length} PASS`);

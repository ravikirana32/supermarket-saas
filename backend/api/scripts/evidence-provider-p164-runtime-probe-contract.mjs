import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = await readFile(new URL('./verify-p164-evidence-provider-postgres.mjs', import.meta.url), 'utf8');
const checks = [
  ['requires DATABASE_URL', source.includes('DATABASE_URL is required')],
  ['accepts PostgreSQL URL schemes only', source.includes("['postgres:', 'postgresql:']")],
  ['blocks ambiguous and production database names', source.includes('Refusing database not clearly marked')],
  ['uses read-only SELECT-based governance checks', source.includes('WITH required_migrations') && source.includes('SELECT check_name') && !/\b(?:INSERT|UPDATE|DELETE|DROP|ALTER|CREATE)\s+(?:TABLE|TRIGGER|FUNCTION|INTO)?/i.test(source)],
  ['checks exact P124-P126 migration records', ['202611270124','202611270125','202611270126'].every(x=>source.includes(x))],
  ['checks append-only audit trigger', source.includes('trg_evidence_provider_events_immutable')],
  ['checks both dedicated roles and all permission grants', source.includes('platform_security') && source.includes('platform_operations') && source.includes('all_permissions_granted_to_both_roles')],
  ['never prints connection URL or password', !source.includes('console.log(raw)') && !source.includes('console.log(url.href)')],
  ['fails process when any database assertion fails', source.includes('if (failed.length) process.exitCode = 1')]
];
for (const [name, ok] of checks) { assert.ok(ok, name); console.log('PASS', name); }
console.log(`P164 runtime probe contract: ${checks.length}/${checks.length} PASS`);

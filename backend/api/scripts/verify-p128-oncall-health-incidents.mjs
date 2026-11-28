import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [migration, packageJsonText, runbook, phase, contractProbe] = await Promise.all([
  read('../../../database/migrations/202611260100-gr07-notification-oncall-health-incidents.sql'),
  read('../package.json'),
  read('../../../docs/runbooks/notification-oncall-health-incidents.md'),
  read('../../../docs/phase-details/P128-GR7-ONCALL-HEALTH-INCIDENTS.md'),
  read('./notification-oncall-p128-health-incident-contract-probe.mjs')
]);
const packageJson = JSON.parse(packageJsonText);
const checks = [
  [migration.includes('notification_oncall_worker_health_incident_events'), 'P128 incident event migration'],
  [migration.includes('notification_oncall_worker_health_one_active_incident_idx') || migration.includes('notification_oncall_worker_health_one_active_incident_idx'), 'single active incident index'],
  [packageJson.scripts['notifications:oncall-health-incident-escalation-worker'], 'escalation worker command'],
  [packageJson.scripts['verify:p128-oncall-health-incidents'], 'P128 verification command'],
  [packageJson.scripts['test:notification-oncall-p128-health-incident-contract'] && contractProbe.includes('P128 health incident contract'), 'P128 contract probe command and source'],
  [runbook.includes('ONCALL_HEALTH_ACK_SLA_MINUTES') && runbook.includes('does not create customer notification outbox records'), 'incident operational runbook'],
  [phase.includes('P128') && phase.includes('acceptance'), 'P128 phase documentation']
];
for (const [ok, label] of checks) { assert.ok(ok, label); console.log(`PASS ${label}`); }
const p127 = spawnSync(process.execPath, ['scripts/verify-p127-oncall-worker-health.mjs'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
assert.equal(p127.status, 0, `P127 regression failed: ${p127.stdout}\n${p127.stderr}`);
console.log('PASS P127 worker health regression');
const p126 = spawnSync(process.execPath, ['scripts/verify-p126-oncall-worker-history.mjs'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
assert.equal(p126.status, 0, `P126 regression failed: ${p126.stdout}\n${p126.stderr}`);
console.log('PASS P126 persistent history regression');
console.log(`P128 source integration: ${checks.length + 2}/${checks.length + 2} PASS`);

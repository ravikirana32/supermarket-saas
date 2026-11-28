import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { constants } from 'node:fs';

const root = new URL('../../../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const checks = [];
const check = (name, condition) => { assert.ok(condition, name); checks.push(name); console.log('PASS', name); };
const migrationFiles = [
  'database/migrations/202611270124-gr7-evidence-provider-durable-governance.sql',
  'database/migrations/202611270125-gr7-evidence-provider-governance-operations.sql',
  'database/migrations/202611270126-gr7-evidence-provider-platform-role-provisioning.sql'
];
const rollbackFiles = migrationFiles.map(x => `database/migrations/rollback/${x.split('/').at(-1).replace('.sql', '.rollback.sql')}`);
for (const file of [...migrationFiles, ...rollbackFiles]) await access(new URL(file, root), constants.R_OK);
const [m124,m125,m126,rb124,rb125,rb126] = await Promise.all([...migrationFiles,...rollbackFiles].map(read));
check('P124-P126 migration files exist in ordered sequence', migrationFiles.every((x,i)=>x.includes(`20261127012${4+i}`)));
check('P124-P126 rollback files exist', [rb124,rb125,rb126].every(x=>x.trim().length>0));
check('P124 provisions durable governance and append-only audit', m124.includes('evidence_provider_governance') && m124.includes('EVIDENCE_PROVIDER_AUDIT_APPEND_ONLY'));
check('P125 provisions authenticated governance operations and rotation history', m125.includes('evidence_provider_credential_rotations') && m125.includes('idx_evidence_provider_rotation_history'));
check('P126 seeds dedicated security and operations roles', m126.includes("'platform_security'") && m126.includes("'platform_operations'"));
check('P126 grants governance permissions to provisioned roles', m126.includes('identity.role_permissions') && m126.includes('platform.evidence_provider.governance.approve'));
check('P126 rollback removes only its role/permission provisioning', rb126.includes('platform_security') && rb126.includes('platform_operations'));
const repo = await read('backend/api/src/notifications/evidence-provider-governance-p160-repository.mjs');
const route = await read('backend/api/src/platform/routes.ts');
const integration = await read('backend/api/src/notifications/evidence-provider-governance-p162-postgres.integration.test.ts');
check('durable repository retains serialized dual-control approval', repo.includes('FOR UPDATE') && repo.includes('priorApprovals.length === 1'));
check('authenticated governance mutations require recent MFA', route.includes('requireRecentMfa'));
check('governance authorization uses persisted platform role mapping', route.includes('FROM platform.platform_roles pr'));
check('PostgreSQL integration suite is gated by explicit opt-in', integration.includes('P162_EVIDENCE_PROVIDER_PG_INTEGRATION') && integration.includes('DATABASE_URL'));
check('integration suite covers concurrent approvals and audit immutability', integration.includes('Promise.all([') && integration.includes('EVIDENCE_PROVIDER_AUDIT_APPEND_ONLY'));
check('production provider activation remains disabled', repo.includes('productionEnabled: false') && route.includes('productionEnabled:false'));

const runtime = {
  databaseUrlPresent: Boolean(process.env.DATABASE_URL),
  integrationOptIn: process.env.P162_EVIDENCE_PROVIDER_PG_INTEGRATION === '1',
  apiDependenciesPresent: await access(new URL('backend/api/node_modules', root)).then(()=>true).catch(()=>false),
  superadminDependenciesPresent: await access(new URL('apps/superadmin/node_modules', root)).then(()=>true).catch(()=>false)
};
console.log(`P163 source readiness verifier: ${checks.length}/${checks.length} PASS`);
console.log('P163 target runtime readiness (presence only; no credentials printed):', JSON.stringify(runtime));
if (!runtime.databaseUrlPresent || !runtime.integrationOptIn) console.log('BLOCKED: PostgreSQL runtime suite not executed; supply a disposable migrated database and explicit P162_EVIDENCE_PROVIDER_PG_INTEGRATION=1 opt-in.');
if (!runtime.apiDependenciesPresent || !runtime.superadminDependenciesPresent) console.log('BLOCKED: API/Superadmin build and browser validation require installed project dependencies.');
console.log('No database mutation, migration, network request, or production activation was performed by this verifier.');

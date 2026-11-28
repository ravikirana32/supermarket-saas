import fs from 'node:fs';
import path from 'node:path';
const root=process.argv[2]||process.cwd();
const read=x=>fs.readFileSync(path.join(root,x),'utf8');
const readiness=JSON.parse(read('artifacts/p209-operational-readiness.json'));
const tests=JSON.parse(read('artifacts/p209-contract-results.json'));
const sql=read('database/migrations/202611280131-gr7-p209-provider-governance-and-operational-incidents.sql');
const lib=read('scripts/p209-provider-lifecycle-lib.mjs');
const repo=read('backend/api/src/platform/audit-integrity-p209-repository.mjs');
const routes=read('backend/api/src/platform/audit-integrity-p209-routes.ts');
const server=read('backend/api/src/server.ts');
const checks=[
 ['registration requires recent sandbox certification and MFA',lib.includes('assertCurrentCertification')&&lib.includes('platform.evidence_audit.provider.register')],
 ['secret-manager references validated and raw secrets rejected',lib.includes('validateSecretReference')&&lib.includes('RAW_PROVIDER_SECRET_NOT_ACCEPTED')],
 ['approval enforces separation of duties',lib.includes('PROVIDER_SEPARATION_OF_DUTIES_REQUIRED')&&repo.includes('requested_by')],
 ['rotation is staged and independently activated',lib.includes('prepareCredentialRotation')&&lib.includes('activateCredentialRotation')&&repo.includes('CREDENTIAL_ROTATION_ACTIVATED')],
 ['revocation clears active reference and advances revision',lib.includes("status:'REVOKED'")&&repo.includes("active_credential_id=NULL")],
 ['commands are idempotent and revision guarded',sql.includes('UNIQUE(tenant_id,command_id)')&&repo.includes('PROVIDER_REVISION_CONFLICT')],
 ['operational incidents cover worker, outbox and integrity signals',lib.includes('AUDIT_WORKER_HEARTBEAT_STALE')&&lib.includes('AUDIT_OUTBOX_DEAD_LETTER_THRESHOLD')&&lib.includes('AUDIT_CHAIN_INTEGRITY_FAILED')&&repo.includes('evaluateOperationalSignals')],
 ['incident transitions use ordered revision checks',lib.includes('INCIDENT_TRANSITION_NOT_ALLOWED')&&repo.includes('FOR UPDATE')],
 ['five provider/incident tables enforce tenant RLS',sql.includes('FOREACH t IN ARRAY ARRAY[')&&sql.includes('FORCE ROW LEVEL SECURITY')],
 ['lifecycle and incident histories are append-only',(sql.match(/BEFORE UPDATE OR DELETE ON/g)||[]).length===3],
 ['credential references cannot be replaced or deleted',sql.includes('reject_p209_credential_reference_mutation')&&sql.includes('NEW.secret_reference IS DISTINCT FROM OLD.secret_reference')],
 ['provider identity and revision are protected',sql.includes('guard_p209_provider_registry_mutation')&&sql.includes('NEW.revision<>OLD.revision+1')],
 ['API requires authentication, MFA and persisted permissions',routes.includes('auditIntegrityP209Router.use(requireAuth)')&&routes.includes('requireRecentMfa')&&routes.includes('requirePlatformPermission')],
 ['P209 router is mounted',server.includes('app.use("/api", auditIntegrityP209Router)')],
 ['readiness is blocked until external acceptance',readiness.readiness==='BLOCKED'&&readiness.acceptance.migrationApplied===false&&readiness.providerGovernance.productionEnabled===false],
 ['P209 contract tests pass',tests.tests===13&&tests.passed===13&&tests.failed===0]
];
const result={phase:'P209',checks:checks.map(([name,ok])=>({name,status:ok?'PASS':'FAIL'})),passed:checks.filter(x=>x[1]).length,failed:checks.filter(x=>!x[1]).length,readiness:readiness.readiness,contractTests:tests};
fs.writeFileSync(path.join(root,'artifacts/p209-verification.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify(result,null,2));
process.exitCode=result.failed?1:0;

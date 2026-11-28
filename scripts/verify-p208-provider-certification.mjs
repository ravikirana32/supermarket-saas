import fs from 'node:fs';import path from 'node:path';
const root=process.argv[2]||process.cwd();const read=x=>fs.readFileSync(path.join(root,x),'utf8');
const readiness=JSON.parse(read('artifacts/p208-operational-readiness.json'));
const tests=JSON.parse(read('artifacts/p208-contract-results.json'));
const sql=read('database/migrations/202611280130-gr7-p208-provider-certification-and-worker-health.sql');
const worker=read('backend/api/scripts/audit-integrity-p207-worker.mjs');
const runner=read('scripts/p208-provider-certification-persistence.mjs');
const routes=read('backend/api/src/platform/audit-integrity-p208-routes.ts');
const server=read('backend/api/src/server.ts');
const checks=[
 ['readiness remains blocked without actual sandbox evidence',readiness.readiness==='BLOCKED'&&readiness.provider.realSandboxRun===false],
 ['provider certification and individual check tables exist',['evidence_audit_provider_certifications','evidence_audit_provider_certification_checks'].every(x=>sql.includes(x))],
 ['worker heartbeat table and worker upsert are wired',sql.includes('evidence_audit_worker_heartbeats')&&worker.includes('recordWorkerHeartbeat')],
 ['certification evidence tables force tenant RLS',(sql.match(/FORCE ROW LEVEL SECURITY/g)||[]).length===3],
 ['certification history is append-only',(sql.match(/BEFORE UPDATE OR DELETE ON/g)||[]).length===2],
 ['production cannot be enabled by certification result',sql.includes('CHECK(production_enabled=FALSE)')&&runner.includes('P208_SANDBOX_RUNNER_CANNOT_ENABLE_PRODUCTION')],
 ['certification runner requires explicit sandbox opt-in',runner.includes('EVIDENCE_PROVIDER_SANDBOX_ENABLED=true is required')],
 ['provider and worker health APIs use persisted permissions',routes.includes('platform.evidence_audit.provider.read')&&routes.includes('platform.evidence_audit.worker.read')],
 ['P208 router is mounted in API server',server.includes('app.use("/api", auditIntegrityP208Router)')],
 ['provider contract suite passed',tests.failed===0&&tests.passed>0]
];
const result={phase:'P208',checks:checks.map(([name,ok])=>({name,status:ok?'PASS':'FAIL'})),passed:checks.filter(x=>x[1]).length,failed:checks.filter(x=>!x[1]).length,readiness:readiness.readiness,contractTests:tests};
fs.writeFileSync(path.join(root,'artifacts/p208-verification.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));process.exitCode=result.failed?1:0;

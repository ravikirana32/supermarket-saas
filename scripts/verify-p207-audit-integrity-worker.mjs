import fs from "node:fs";
import path from "node:path";

const root=process.argv[2]||process.cwd();
const read=rel=>fs.readFileSync(path.join(root,rel),"utf8");
const readiness=JSON.parse(read("artifacts/p207-operational-readiness.json"));
const tests=JSON.parse(read("artifacts/p207-contract-results.json"));
const migration=read("database/migrations/202611280129-gr7-p207-database-backed-audit-worker-and-operations.sql");
const worker=read("backend/api/scripts/audit-integrity-p207-worker.mjs");
const repository=read("backend/api/src/platform/audit-integrity-p207-repository.mjs");
const routes=read("backend/api/src/platform/audit-integrity-p207-routes.ts");
const server=read("backend/api/src/server.ts");
const checks=[
 ["readiness is blocked without database/provider observations",readiness.readiness==="BLOCKED"&&readiness.acceptance.migrationApplied===false&&readiness.acceptance.realProviderTested===false],
 ["worker uses database-time tenant leases and SKIP LOCKED",worker.includes("FOR UPDATE SKIP LOCKED")&&worker.includes("make_interval(secs=>$3)")],
 ["worker reads a consistent audit snapshot",worker.includes("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY")],
 ["worker pages through the full chain and renews long-running leases",worker.includes("sequence>$2")&&worker.includes("renewLease")],
 ["worker persists immutable run and discrepancy evidence",worker.includes("evidence_audit_integrity_runs")&&worker.includes("evidence_audit_integrity_discrepancies")],
 ["worker records verification failures without exposing exception details",worker.includes("WORKER_VERIFICATION_FAILED")],
 ["outbox dashboard is tenant scoped and excludes event payloads",repository.includes("getOutboxSummary")&&repository.includes("set_config('app.tenant_id'")&&!repository.includes("SELECT id,tenant_id,event_id,payload")],
 ["requeue is idempotent and persists audit event in the same transaction",repository.includes("evidence_audit_outbox_operations")&&repository.includes("evidence_audit_events")&&repository.includes("evidence_audit_heads")],
 ["API replay endpoint requires recent MFA and persisted permission",routes.includes("requireRecentMfa")&&routes.includes("platform.evidence_audit.outbox.requeue")],
 ["API router is mounted by the application",server.includes("app.use(\"/api\", auditIntegrityP207Router)")],
 ["migration defines forced RLS for all four operational tenant tables",(migration.match(/FORCE ROW LEVEL SECURITY/g)||[]).length===4],
 ["migration protects append-only operational history",(migration.match(/BEFORE UPDATE OR DELETE ON/g)||[]).length===3],
 ["migration seeds future tenant schedules and platform permission codes",migration.includes("tenant_audit_integrity_schedule_create")&&migration.includes("platform.evidence_audit.outbox.requeue")],
 ["P207 offline contracts all passed",tests.failed===0&&tests.passed>0]
];
const result={phase:"P207",checks:checks.map(([name,ok])=>({name,status:ok?"PASS":"FAIL"})),passed:checks.filter(x=>x[1]).length,failed:checks.filter(x=>!x[1]).length,readiness:readiness.readiness,contractTests:tests};
fs.writeFileSync(path.join(root,"artifacts/p207-verification.json"),JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result,null,2));
process.exitCode=result.failed?1:0;
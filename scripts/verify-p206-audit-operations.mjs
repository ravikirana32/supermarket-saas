import fs from "node:fs";
import path from "node:path";
const root = process.argv[2] || process.cwd();
const read = rel => fs.readFileSync(path.join(root, rel), "utf8");
const readiness = JSON.parse(read("artifacts/p206-operational-readiness.json"));
const report = JSON.parse(read("artifacts/p206-operational-report.json"));
const sql = read("database/migrations/202611280128-gr7-audit-integrity-and-outbox-operations.sql");
const lib = read("scripts/p206-audit-operations-lib.mjs");
const tests = JSON.parse(read("artifacts/p206-contract-results.json"));
const checks = [
  ["readiness remains blocked without PostgreSQL/provider evidence", readiness.readiness === "BLOCKED" && readiness.acceptance.migrationApplied === false && readiness.providerFailureHarness.realProviderConfigured === false],
  ["integrity schedule, run and discrepancy tables exist", ["evidence_audit_integrity_schedules","evidence_audit_integrity_runs","evidence_audit_integrity_discrepancies"].every(x => sql.includes(x))],
  ["cleanup approval and append-only event tables exist", ["evidence_audit_cleanup_approvals","evidence_audit_cleanup_approval_events"].every(x => sql.includes(x))],
  ["all five new tenant tables force row-level security", (sql.match(/FORCE ROW LEVEL SECURITY/g) || []).length === 5],
  ["integrity runs, discrepancies and cleanup events are immutable", (sql.match(/BEFORE UPDATE OR DELETE ON/g) || []).length === 3],
  ["outbox dead-letter fields and index are present", sql.includes("dead_lettered_at") && sql.includes("evidence_audit_outbox_dead_letter_idx") && sql.includes("evidence_audit_outbox_dead_letter_stamp")],
  ["integrity evaluator keeps missing observation distinct from healthy", lib.includes('status: "NOT_OBSERVED"') && lib.includes('status: verified.valid ? "HEALTHY" : "FAILED"')],
  ["dead-letter requeue requires tenant, permission, MFA and step-up", ["identity.audit_outbox.requeue","OUTBOX_REQUEUE_MFA_REQUIRED","OUTBOX_REQUEUE_STEP_UP_REQUIRED"].every(x => lib.includes(x))],
  ["provider harness covers before-write and after-write ambiguity", ["timeout-before-write","timeout-after-write","HEAD_CONFIRMED_PRIOR_WRITE","SAFE_RETRY_AFTER_HEAD_MISS"].every(x => lib.includes(x))],
  ["cleanup requires separate approver/executor and fresh rechecks", ["CLEANUP_SEPARATION_OF_DUTIES_REQUIRED","CLEANUP_EXECUTOR_SEPARATION_REQUIRED","CLEANUP_EXECUTION_RETENTION_OR_COMMIT_BLOCKED"].every(x => lib.includes(x))],
  ["cleanup authorization does not perform deletion", lib.includes("deleteProviderObject: false")],
  ["P206 source contract test suite passed", tests.failed === 0 && tests.passed > 0],
  ["report does not claim runtime or provider acceptance", report.runtimeAcceptanceStatus === "NOT_RUN" && report.providerFailureHarness.executedAgainstRealProvider === false]
];
const result = { phase:"P206", checks:checks.map(([name,ok])=>({name,status:ok?"PASS":"FAIL"})), passed:checks.filter(x=>x[1]).length, failed:checks.filter(x=>!x[1]).length, readiness:readiness.readiness, contractTests:tests };
fs.writeFileSync(path.join(root,"artifacts/p206-verification.json"), JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result,null,2));
process.exitCode = result.failed ? 1 : 0;

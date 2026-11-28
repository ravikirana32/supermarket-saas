import fs from "node:fs";import path from "node:path";
const root=process.argv[2]||process.cwd(),a=path.join(root,"artifacts");
const readiness=JSON.parse(fs.readFileSync(path.join(a,"p205-operational-readiness.json"),"utf8"));
const report=JSON.parse(fs.readFileSync(path.join(a,"p205-operational-report.json"),"utf8"));
const migration=fs.readFileSync(path.join(root,"database/migrations/202611280127-gr7-durable-evidence-audit-and-upload-recovery.sql"),"utf8");
const checks=[
 ["readiness remains blocked without database/provider evidence",readiness.readiness==="BLOCKED"],
 ["durable audit tables are defined",["evidence_audit_heads","evidence_audit_events"].every(x=>migration.includes(x))],
 ["transactional audit delivery outbox is defined",migration.includes("evidence_audit_delivery_outbox")],
 ["upload intent and reconciliation tables are defined",migration.includes("evidence_upload_intents")&&migration.includes("evidence_upload_reconciliation_runs")],
 ["all new tenant tables force RLS",(migration.match(/FORCE ROW LEVEL SECURITY/g)||[]).length===5],
 ["audit and reconciliation evidence are append-only",(migration.match(/BEFORE UPDATE OR DELETE ON/g)||[]).length===2],
 ["no runtime/database acceptance is claimed",readiness.acceptance.migrationApplied===false&&report.runtimeAcceptanceStatus==="NOT_RUN"],
 ["no fabricated events or upload intents",report.audit.count===0&&report.outbox.total===0&&report.uploads.total===0]
];
const result={phase:"P205",checks:checks.map(([name,ok])=>({name,status:ok?"PASS":"FAIL"})),passed:checks.filter(x=>x[1]).length,failed:checks.filter(x=>!x[1]).length,readiness:readiness.readiness};
fs.writeFileSync(path.join(a,"p205-verification.json"),JSON.stringify(result,null,2)+"\n");console.log(JSON.stringify(result,null,2));process.exitCode=result.failed?1:0;

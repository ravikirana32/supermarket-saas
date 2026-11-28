import fs from "node:fs";import path from "node:path";
const root=process.argv[2]||process.cwd(),a=path.join(root,"artifacts");
const readiness=JSON.parse(fs.readFileSync(path.join(a,"p204-readiness.json"),"utf8"));
const workflow=JSON.parse(fs.readFileSync(path.join(a,"p204-workflow-report.json"),"utf8"));
const checks=[
["provider remains explicitly unconfigured",readiness.readiness==="BLOCKED"&&readiness.provider.missing.length>0],
["identity integration remains explicitly unconfigured",readiness.identity.missing.length>0],
["no fabricated evidence records",readiness.evidence.count===0],
["audit ledger has no fabricated events",readiness.audit.count===0],
["reconciliation findings are visible",Array.isArray(workflow.reconciliation.findings)],
["runtime persistence is not claimed",workflow.persistenceMode==="REFERENCE_IN_MEMORY_CONTRACT_ONLY"],
["signature verification remains upstream",workflow.identitySignatureVerification==="UPSTREAM_REQUIRED"],
["no credentials included",!/(secret|password|access_token)\\s*[:=]\\s*["'][^"']+/i.test(JSON.stringify({readiness,workflow}))]
];
const report={phase:"P204",checks:checks.map(([name,ok])=>({name,status:ok?"PASS":"FAIL"})),passed:checks.filter(x=>x[1]).length,failed:checks.filter(x=>!x[1]).length,releaseReadiness:readiness.readiness};
fs.writeFileSync(path.join(a,"p204-verification.json"),JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report,null,2));process.exitCode=report.failed?1:0;

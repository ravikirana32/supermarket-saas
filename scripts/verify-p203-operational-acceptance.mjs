import fs from "node:fs";import path from "node:path";
const root=process.argv[2]||process.cwd(),a=path.join(root,"artifacts");
const out=JSON.parse(fs.readFileSync(path.join(a,"p203-operational-acceptance.json"),"utf8"));
const checks=[
["provider explicitly unconfigured",out.operationalAcceptance.adapter.configured===false],
["identity integration explicitly unconfigured",out.operationalAcceptance.identity.configured===false],
["no fabricated lifecycle records",out.lifecycle.total===0],
["P201 blockers inherited",out.inheritedP201.blockerCount===19],
["operational acceptance blocked",out.operationalAcceptance.readiness==="BLOCKED"],
["release readiness blocked",out.releaseReadiness==="BLOCKED"],
["audit validity reported",typeof out.operationalAcceptance.audit.valid==="boolean"],
["no credentials included",!/(secret|password|access_token)\\s*[:=]\\s*["'][^"']+/i.test(JSON.stringify(out))]
];
const report={phase:"P203",checks:checks.map(([name,ok])=>({name,status:ok?"PASS":"FAIL"})),passed:checks.filter(x=>x[1]).length,failed:checks.filter(x=>!x[1]).length,releaseReadiness:out.releaseReadiness};
fs.writeFileSync(path.join(a,"p203-verification.json"),JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report,null,2));process.exitCode=report.failed?1:0;

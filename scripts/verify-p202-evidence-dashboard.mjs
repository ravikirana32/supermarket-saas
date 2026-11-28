import fs from "node:fs";import path from "node:path";
import {validateDashboard,validateEvidenceStoreAdapter,validateEvidenceReference} from "./p202-protected-evidence-access-lib.mjs";
const root=process.argv[2]||process.cwd(),a=path.join(root,"artifacts");
const report=JSON.parse(fs.readFileSync(path.join(a,"p202-protected-evidence-dashboard.json"),"utf8"));
const checks=[
["dashboard schema validation",validateDashboard(report.dashboard).valid],
["dashboard validation report valid",report.validation.valid],
["P201 blockers inherited",report.dashboard.blockerCount===19],
["release gate blocked",report.dashboard.releaseGate.ready===false],
["pending work has next actions",report.dashboard.nextActions.length>0],
["store adapter is not falsely declared ready",!report.adapterReadiness.valid],
["reference template fails closed",!report.referenceTemplateValidation.valid],
["adapter contract lists all methods",Object.keys(report.evidenceStoreContract.methods).length===5]
];
const out={phase:"P202",checks:checks.map(([name,ok])=>({name,status:ok?"PASS":"FAIL"})),passed:checks.filter(x=>x[1]).length,failed:checks.filter(x=>!x[1]).length,readiness:report.dashboard.readiness,blockers:report.dashboard.blockerCount};
fs.writeFileSync(path.join(a,"p202-verification.json"),JSON.stringify(out,null,2)+"\n");console.log(JSON.stringify(out,null,2));process.exitCode=out.failed?1:0;

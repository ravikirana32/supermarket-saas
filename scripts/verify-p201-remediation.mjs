import fs from "node:fs";import path from "node:path";
import {buildRemediation,validateHashChain} from "./p201-remediation-ledger-lib.mjs";
const root=process.argv[2]||process.cwd(),a=path.join(root,"artifacts");
const dec=JSON.parse(fs.readFileSync(path.join(a,"p201-owner-decisions.json"),"utf8"));
const ev=JSON.parse(fs.readFileSync(path.join(a,"p201-evidence-submissions.json"),"utf8"));
const chain=JSON.parse(fs.readFileSync(path.join(a,"p201-audit-chain.json"),"utf8"));
const r=buildRemediation(root,dec.records,ev.records),c=validateHashChain(chain.records);
const checks=[
["five required decisions represented",r.decisionChecks.length===5],
["seven evidence requirements represented",r.evidenceChecks.length===7],
["pending decisions never become approved",r.summary.approvedDecisionCount===0],
["missing evidence remains blocked",r.summary.verifiedEvidenceCount===0],
["P200 blockers are inherited",r.summary.inheritedP200Blockers>0],
["readiness remains blocked",r.summary.readiness==="BLOCKED"],
["audit chain verifies",c.valid],
["blocker count reconciles",r.summary.blockerCount===r.blockers.length]
];
const report={phase:"P201",checks:checks.map(([name,ok])=>({name,status:ok?"PASS":"FAIL"})),passed:checks.filter(x=>x[1]).length,failed:checks.filter(x=>!x[1]).length,readiness:r.summary.readiness,blockers:r.summary.blockerCount};
fs.writeFileSync(path.join(a,"p201-verification.json"),JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report,null,2));process.exitCode=report.failed?1:0;

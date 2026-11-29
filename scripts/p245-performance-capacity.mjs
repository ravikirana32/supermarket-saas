import fs from "node:fs";import path from "node:path";import {fileURLToPath} from "node:url";
export function evaluatePerformanceEvidence(report,budget){
 const errors=[];
 if(!report||report.phase!=="P227")errors.push("LOAD_REPORT_INVALID");
 if(!budget?.healthEndpoint)errors.push("PERFORMANCE_BUDGET_INVALID");
 const b=budget?.healthEndpoint??{},lat=report?.latencyMs??{};
 if(!Number.isFinite(report?.requests)||report.requests<1)errors.push("NO_REQUESTS_EXECUTED");
 if(!Number.isFinite(report?.failed)||report.failed!==0)errors.push("REQUEST_FAILURES_PRESENT");
 if(!Number.isFinite(report?.errorRate)||report.errorRate>(b.maxErrorRate??0))errors.push("ERROR_RATE_BUDGET_EXCEEDED");
 if(!Number.isFinite(lat.p95)||lat.p95>(b.p95MaxMs??Infinity))errors.push("P95_LATENCY_BUDGET_EXCEEDED");
 if(!Number.isFinite(lat.p99)||lat.p99>(b.p99MaxMs??Infinity))errors.push("P99_LATENCY_BUDGET_EXCEEDED");
 return {phase:"P245",valid:errors.length===0,requests:report?.requests??0,failed:report?.failed??null,errorRate:report?.errorRate??null,latencyMs:lat,budget:{p95MaxMs:b.p95MaxMs??null,p99MaxMs:b.p99MaxMs??null,maxErrorRate:b.maxErrorRate??null},errors};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const [reportFile,budgetFile]=process.argv.slice(2);if(!reportFile||!budgetFile)throw Error("Usage: node scripts/p245-performance-capacity.mjs REPORT.json BUDGET.json");const r=evaluatePerformanceEvidence(JSON.parse(fs.readFileSync(reportFile,"utf8")),JSON.parse(fs.readFileSync(budgetFile,"utf8")));console.log(JSON.stringify(r,null,2));if(!r.valid)process.exitCode=1;}catch(e){console.error("P245_PERFORMANCE_EVIDENCE_ERROR",e.message);process.exitCode=1;}
}

#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {analyzeDependencyGraph,validateSecurityEvidence} from "./p194-dependency-graph-lib.mjs";
const lockPath=path.resolve("pnpm-lock.yaml");
const outDir="artifacts";
fs.mkdirSync(outDir,{recursive:true});
if(!fs.existsSync(lockPath)){
 const report={status:"BLOCKED",blockers:["REAL_PNPM_LOCKFILE_MISSING"],note:"No lockfile was created or fetched. Supply the owner-approved real lockfile before graph analysis."};
 fs.writeFileSync(path.join(outDir,"p194-dependency-graph-audit.json"),JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify(report,null,2));process.exitCode=2;
}else{
 const graph=analyzeDependencyGraph(fs.readFileSync(lockPath,"utf8"));
 fs.writeFileSync(path.join(outDir,"p194-dependency-graph-audit.json"),JSON.stringify(graph,null,2)+"\n");
 console.log(JSON.stringify(graph.summary,null,2));
 if(graph.status==="BLOCKED")process.exitCode=2;
}
const evidencePath="artifacts/p194-security-evidence.json";
if(fs.existsSync(evidencePath)){
 const evidence=JSON.parse(fs.readFileSync(evidencePath,"utf8")), files={};
 for(const item of evidence.evidenceFiles||[])if(fs.existsSync(item.path))files[item.path]=fs.readFileSync(item.path);
 const result=validateSecurityEvidence({evidence,files});
 fs.writeFileSync(path.join(outDir,"p194-security-evidence-validation.json"),JSON.stringify(result,null,2)+"\n");
 console.log("Security evidence intake:",result.status);
}else{
 const result={status:"NOT_SUPPLIED",securityConclusion:"NOT_ASSESSED_BY_THIS_VALIDATOR",note:"No advisory database or SBOM supplied; no security findings are inferred."};
 fs.writeFileSync(path.join(outDir,"p194-security-evidence-validation.json"),JSON.stringify(result,null,2)+"\n");
}

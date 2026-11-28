#!/usr/bin/env node
import fs from "node:fs";
import {loadWorkspaceManifests,buildP195Review} from "./p195-workspace-review-lib.mjs";
const lockPath="pnpm-lock.yaml",out="artifacts/p195-workspace-review.json";
if(!fs.existsSync(lockPath)){
 const result={phase:"P195",status:"BLOCKED",blockers:["REAL_PNPM_LOCKFILE_MISSING"],note:"Workspace coverage and snapshot parity require the exact owner-approved pnpm lockfile; no lockfile was generated or fetched."};
 fs.writeFileSync(out,JSON.stringify(result,null,2)+"\n");console.log(JSON.stringify(result,null,2));process.exitCode=2;
}else{
 const loaded=loadWorkspaceManifests(".");
 const result=buildP195Review({lockfileText:fs.readFileSync(lockPath,"utf8"),...loaded});
 fs.writeFileSync(out,JSON.stringify(result,null,2)+"\n");console.log(JSON.stringify({status:result.status,workspaceCoverage:result.workspaceCoverage.summary,snapshotParity:result.snapshotParity.summary},null,2));
 if(result.status==="BLOCKED")process.exitCode=2;
}

#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const exists=p=>fs.existsSync(path.join(root,p));
const hash=p=>crypto.createHash("sha256").update(fs.readFileSync(path.join(root,p))).digest("hex");
const errors=[];
const lock="pnpm-lock.yaml",approval="artifacts/p180-lockfile-approval-evidence.json",install="artifacts/p181-frozen-install-evidence.json";
if(!exists(lock))errors.push("Real pnpm-lock.yaml missing");
if(!exists(approval))errors.push("P180 owner approval evidence missing");
if(!exists(install))errors.push("P181 frozen-install evidence missing");
let evidence=null;
try{if(exists(install))evidence=JSON.parse(fs.readFileSync(path.join(root,install),"utf8"))}catch{errors.push("P181 install evidence JSON invalid")}
if(evidence){
 const lockHash=exists(lock)?hash(lock):null;
 const approvalHash=exists(approval)?hash(approval):null;
 if(evidence.phase!=="P181")errors.push("Install evidence phase must be P181");
 if(evidence.outcome!=="PASS"||evidence.exitCode!==0)errors.push("Frozen installation must have a successful exit code");
 if(evidence.lifecycleScripts!=="DISABLED")errors.push("Lifecycle scripts must have been disabled during frozen installation");
 if(evidence.lockfileSha256!==lockHash)errors.push("Install evidence lockfile SHA-256 is stale");
 if(evidence.approvalEvidenceSha256!==approvalHash)errors.push("Install evidence P180 approval SHA-256 is stale");
 if(evidence.packageManager!=="pnpm@10.0.0")errors.push("Install evidence package manager pin mismatch");
}
const result={phase:"P189",check:"post-install-evidence-chain",status:errors.length?"BLOCKED":"PASS",errors,verifiedAt:new Date().toISOString(),safety:"Evidence verification only; no package installation or build is performed."};
console.log(JSON.stringify(result,null,2));
process.exit(errors.length?2:0);

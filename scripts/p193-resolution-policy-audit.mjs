#!/usr/bin/env node
import fs from "node:fs";import path from "node:path";
import {fileURLToPath} from "node:url";
import {parsePnpmLock,auditResolutionPolicy} from "./p193-resolution-policy-lib.mjs";
import {sha256} from "./p192-lockfile-provenance-lib.mjs";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const manifests=["package.json","backend/api/package.json","apps/superadmin/package.json","apps/storefront/package.json","apps/pos-desktop/package.json","apps/customer-mobile/package.json"].map(p=>({path:p,name:read(p).name,data:read(p)}));
const policy=read("artifacts/p193-dependency-resolution-policy.json");
const lock=path.join(root,"pnpm-lock.yaml");
const result={phase:"P193",generatedAt:new Date().toISOString(),policySha256:sha256(fs.readFileSync(path.join(root,"artifacts/p193-dependency-resolution-policy.json"))),
 policyStatus:policy.status,lockfilePresent:fs.existsSync(lock),lockfileSha256:fs.existsSync(lock)?sha256(fs.readFileSync(lock)):null,
 status:"BLOCKED",findings:[],inventory:null,execution:{registryAccess:false,lockfileGeneration:false,installation:false,builds:false}};
if(!result.lockfilePresent){result.findings.push({severity:"BLOCK",code:"REAL_LOCKFILE_MISSING"});}
else{
 const parsed=parsePnpmLock(fs.readFileSync(lock,"utf8"));
 const audit=auditResolutionPolicy({parsed,manifests,policy});
 result.status=audit.status;result.findings.push(...parsed.errors.map(code=>({severity:"BLOCK",code})),...audit.findings);result.inventory=audit.inventory;
}
if(policy.status!=="APPROVED")result.findings.push({severity:"REVIEW",code:"POLICY_OWNER_APPROVAL_PENDING"});
if(result.findings.some(x=>x.severity==="BLOCK"))result.status="BLOCKED";
else if(result.findings.length)result.status="REVIEW_REQUIRED";
fs.writeFileSync(path.join(root,"artifacts/p193-resolution-policy-audit.json"),JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result,null,2));
if(result.status==="BLOCKED")process.exit(2);

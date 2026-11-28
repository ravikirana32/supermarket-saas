#!/usr/bin/env node
import fs from "node:fs";import path from "node:path";import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),".."),c=[];
const ok=(n,v)=>c.push({name:n,status:v?"PASS":"FAIL"}),has=p=>fs.existsSync(path.join(root,p));
for(const p of ["scripts/p193-resolution-policy-lib.mjs","scripts/p193-resolution-policy-audit.mjs","scripts/p193-contract.test.mjs","artifacts/p193-dependency-resolution-policy.json","artifacts/p193-resolution-policy-audit.json","docs/phase-details/P193-GR7-RESOLUTION-POLICY.md","docs/runbooks/gr7-p193-resolution-policy.md","P193-DELIVERY-REPORT.md","P193-IMPLEMENTATION-CHECKLIST.md","P193-VERIFICATION-REPORT.md"])ok(`${p} exists`,has(p));
const r=has("artifacts/p193-resolution-policy-audit.json")?JSON.parse(fs.readFileSync(path.join(root,"artifacts/p193-resolution-policy-audit.json"))):null;
ok("P193 audit blocks missing lockfile",r?.findings?.some(x=>x.code==="REAL_LOCKFILE_MISSING"));
ok("Policy remains pending owner approval",r?.policyStatus==="POLICY_BASELINE_PENDING_OWNER_REVIEW");
ok("No execution operations are enabled",r?.execution?.registryAccess===false&&r?.execution?.installation===false&&r?.execution?.builds===false);
const bad=c.filter(x=>x.status!=="PASS");console.log(JSON.stringify({phase:"P193",passed:c.length-bad.length,total:c.length,checks:c},null,2));if(bad.length)process.exit(1);

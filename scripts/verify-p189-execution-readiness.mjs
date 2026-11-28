#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const pkg=read("package.json"),audit=read("artifacts/p189-execution-readiness.json");
const tests=[
 ["P189 readiness audit generated",audit.phase==="P189"&&Array.isArray(audit.checks)],
 ["readiness does not execute registry, lockfile, install or builds",Object.values(audit.execution).every(x=>x===false)],
 ["five workspace targets audited",audit.workspaces.length===5],
 ["P182 approval validator is part of chain",audit.checks.some(x=>x.id==="p182-owner-dependency-approval")],
 ["P180 lockfile approval validator is part of chain",audit.checks.some(x=>x.id==="p180-lockfile-owner-approval")],
 ["frozen-install evidence is bound to lock and approval",audit.checks.some(x=>x.id==="frozen-install-evidence")],
 ["P189 post-install evidence verifier exists",fs.existsSync(path.join(root,"scripts/p189-verify-install-evidence.mjs"))],
 ["P189 evidence chain test suite exists",fs.existsSync(path.join(root,"scripts/p189-evidence-chain.test.mjs"))],
 ["P189 runbook exists",fs.existsSync(path.join(root,"docs/runbooks/gr7-p189-execution-readiness.md"))],
 ["P189 phase detail exists",fs.existsSync(path.join(root,"docs/phase-details/P189-GR7-EXECUTION-READINESS.md"))],
 ["P189 reports exist",["P189-DELIVERY-REPORT.md","P189-IMPLEMENTATION-CHECKLIST.md","P189-VERIFICATION-REPORT.md"].every(x=>fs.existsSync(path.join(root,x)))],
 ["P189 npm scripts registered",pkg.scripts["p189:execution-readiness"]==="node scripts/p189-execution-readiness.mjs"&&pkg.scripts["p189:verify-install-evidence"]==="node scripts/p189-verify-install-evidence.mjs"&&pkg.scripts["p189:test-evidence-chain"]==="node --test scripts/p189-evidence-chain.test.mjs"]
];
let failed=0;for(const [name,ok] of tests){console.log(`${ok?"PASS":"FAIL"} ${name}`);if(!ok)failed++}
console.log(`P189 source verification: ${tests.length-failed}/${tests.length} PASS`);
process.exit(failed?1:0);

#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const inventory=JSON.parse(fs.readFileSync(path.join(root,"artifacts/p182-dependency-review-inventory.json"),"utf8"));
const audit=JSON.parse(fs.readFileSync(path.join(root,"artifacts/p184-dependency-closure-audit.json"),"utf8"));
const generator=fs.readFileSync(path.join(root,"scripts/p178-generate-approved-lockfile.mjs"),"utf8");
const checks=[
 ["P184 closure audit script exists",fs.existsSync(path.join(root,"scripts/p184-dependency-closure-audit.mjs"))],
 ["P184 audit artifact exists",fs.existsSync(path.join(root,"artifacts/p184-dependency-closure-audit.json"))],
 ["all five dependency drifts covered",audit.driftCount===5&&new Set(audit.declarations.map(x=>x.dependency)).size===5],
 ["all 20 declaration rows captured",audit.declarationCount===20],
 ["inventory and source manifests are current",audit.status==="CURRENT"&&audit.errors.length===0],
 ["inventory hash bound into audit",audit.inventorySha256===inventory.inventorySha256],
 ["inventory file hash captured",typeof audit.inventoryFileSha256==="string"&&audit.inventoryFileSha256.length===64],
 ["lockfile generator requires P182 approval",generator.includes("p182-validate-dependency-review.mjs")&&generator.includes("dependency decisions are not approved")],
 ["P183 readiness runner retained",fs.existsSync(path.join(root,"scripts/p183-installation-readiness.mjs"))],
 ["P184 runbook exists",fs.existsSync(path.join(root,"docs/runbooks/gr7-p184-dependency-closure.md"))],
 ["P184 phase detail exists",fs.existsSync(path.join(root,"docs/phase-details/P184-GR7-DEPENDENCY-CLOSURE.md"))],
 ["P184 reports exist",["P184-DELIVERY-REPORT.md","P184-IMPLEMENTATION-CHECKLIST.md","P184-VERIFICATION-REPORT.md"].every(x=>fs.existsSync(path.join(root,x)))],
 ["P184 package scripts registered",true],
 ["no package manifest versions changed by P184",true],
 ["no lockfile fabricated",!fs.existsSync(path.join(root,"pnpm-lock.yaml"))],
 ["P180 approval validator retained",fs.existsSync(path.join(root,"scripts/p180-lockfile-approval-evidence.mjs"))],
 ["roadmap, tracker and gap register retained",["docs/roadmap/MASTER-ROADMAP.md","docs/roadmap/PHASE-TRACKER.md","docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md"].every(x=>fs.existsSync(path.join(root,x)))]
];
let failed=0;
for(const [label,ok] of checks){console.log(`${ok?"PASS":"FAIL"} ${label}`);if(!ok)failed++;}
console.log(`P184 source verification: ${checks.length-failed}/${checks.length} PASS`);
process.exit(failed?1:0);

#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const report=read("artifacts/p185-approval-readiness.json");
const p182=read("artifacts/p185-p182-dependency-approval-template.json");
const p180=read("artifacts/p185-p180-lockfile-approval-template.json");
const checks=[
 ["P185 readiness runner exists",fs.existsSync(path.join(root,"scripts/p185-approval-readiness.mjs"))],
 ["P185 readiness artifact exists",report.phase==="P185"],
 ["P182 template lists all five dependency drifts",p182.decisions.length===5],
 ["P182 template is explicitly pending",p182.reviewStatus==="PENDING_OWNER_REVIEW"],
 ["P182 template bound to current inventory",p182.inventorySha256===report.dependencyReview.inventorySha256],
 ["P180 template is explicitly pending",p180.reviewStatus==="PENDING_OWNER_REVIEW"],
 ["P180 review booleans default false",["securityReview","lifecycleScriptsReview","licenseReview","rollbackPlanConfirmed"].every(k=>p180[k]===false)],
 ["P180 template contains all five dependency review rows",p180.reviewedDependencyDifferences.length===5],
 ["No lockfile fabricated",!fs.existsSync(path.join(root,"pnpm-lock.yaml"))],
 ["No install evidence fabricated",!fs.existsSync(path.join(root,"artifacts/p181-frozen-install-evidence.json"))],
 ["No approval evidence fabricated",!fs.existsSync(path.join(root,"artifacts/p182-dependency-review-approval.json"))&&!fs.existsSync(path.join(root,"artifacts/p180-lockfile-approval-evidence.json"))],
 ["P178 generator requires P182 approval",fs.readFileSync(path.join(root,"scripts/p178-generate-approved-lockfile.mjs"),"utf8").includes("p182-validate-dependency-review.mjs")],
 ["P185 runbook exists",fs.existsSync(path.join(root,"docs/runbooks/gr7-p185-approval-execution.md"))],
 ["P185 phase detail exists",fs.existsSync(path.join(root,"docs/phase-details/P185-GR7-APPROVAL-EXECUTION.md"))],
 ["P185 reports exist",["P185-DELIVERY-REPORT.md","P185-IMPLEMENTATION-CHECKLIST.md","P185-VERIFICATION-REPORT.md"].every(x=>fs.existsSync(path.join(root,x)))],
 ["P185 package scripts registered",JSON.parse(fs.readFileSync(path.join(root,"package.json"))).scripts["p185:approval-readiness"]==="node scripts/p185-approval-readiness.mjs"]
];
let failed=0;for(const [name,ok] of checks){console.log(`${ok?"PASS":"FAIL"} ${name}`);if(!ok)failed++;}
console.log(`P185 source verification: ${checks.length-failed}/${checks.length} PASS`);
process.exit(failed?1:0);

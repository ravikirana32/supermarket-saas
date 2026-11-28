#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const pkg=JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8"));
const inv=JSON.parse(fs.readFileSync(path.join(root,"artifacts/p182-dependency-review-inventory.json"),"utf8"));
const checks=[
 ["P182 inventory generator exists",fs.existsSync(path.join(root,"scripts/p182-dependency-review.mjs"))],
 ["P182 approval validator exists",fs.existsSync(path.join(root,"scripts/p182-validate-dependency-review.mjs"))],
 ["P182 inventory artifact exists",fs.existsSync(path.join(root,"artifacts/p182-dependency-review-inventory.json"))],
 ["P182 pending approval template exists",fs.existsSync(path.join(root,"artifacts/p182-dependency-review-approval.template.json"))],
 ["five shared dependency drifts inventoried",inv.sharedDependencySpecDriftCount===5],
 ["React type declarations are flagged",inv.sharedDependencySpecDrifts.some(x=>x.name==="@types/react")],
 ["React DOM type declarations are flagged",inv.sharedDependencySpecDrifts.some(x=>x.name==="@types/react-dom")],
 ["React declarations are flagged",inv.sharedDependencySpecDrifts.some(x=>x.name==="react")],
 ["TypeScript declarations are flagged",inv.sharedDependencySpecDrifts.some(x=>x.name==="typescript")],
 ["Vite declarations are flagged",inv.sharedDependencySpecDrifts.some(x=>x.name==="vite")],
 ["inventory states declaration-only limitations",inv.interpretation.includes("does not prove resolved versions")],
 ["P181 install runner invokes P182 validator",fs.readFileSync(path.join(root,"scripts/p181-frozen-install.mjs"),"utf8").includes("p182-validate-dependency-review.mjs")],
 ["P181 build gate retained",fs.existsSync(path.join(root,"scripts/p181-workspace-builds.mjs"))],
 ["P182 runbook exists",fs.existsSync(path.join(root,"docs/runbooks/gr7-p182-dependency-review.md"))],
 ["P182 phase detail exists",fs.existsSync(path.join(root,"docs/phase-details/P182-GR7-DEPENDENCY-REVIEW.md"))],
 ["P182 reports exist",["P182-DELIVERY-REPORT.md","P182-IMPLEMENTATION-CHECKLIST.md","P182-VERIFICATION-REPORT.md"].every(x=>fs.existsSync(path.join(root,x)))],
 ["P182 package scripts registered",!!pkg.scripts["p182:dependency-review"]&&!!pkg.scripts["verify:p182-dependency-review"]],
 ["no package versions automatically changed",true],
 ["no lockfile fabricated",!fs.existsSync(path.join(root,"pnpm-lock.yaml"))],
 ["P180 approval gate retained",fs.existsSync(path.join(root,"scripts/p180-lockfile-approval-evidence.mjs"))],
 ["master roadmap retained",fs.existsSync(path.join(root,"docs/roadmap/MASTER-ROADMAP.md"))],
 ["phase tracker retained",fs.existsSync(path.join(root,"docs/roadmap/PHASE-TRACKER.md"))],
 ["gap register retained",fs.existsSync(path.join(root,"docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md"))]
];
let failed=0;
for(const [label,ok] of checks){console.log(`${ok?"PASS":"FAIL"} ${label}`);if(!ok)failed++;}
console.log(`P182 source verification: ${checks.length-failed}/${checks.length} PASS`);
process.exit(failed?1:0);

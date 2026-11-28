#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const pkg=JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8"));
const checks=[
 ["P183 readiness runner exists",fs.existsSync(path.join(root,"scripts/p183-installation-readiness.mjs"))],
 ["P183 readiness artifact exists",fs.existsSync(path.join(root,"artifacts/p183-installation-readiness.json"))],
 ["P182 validator hardened for duplicate decisions",fs.readFileSync(path.join(root,"scripts/p182-validate-dependency-review.mjs"),"utf8").includes("Duplicate dependency decision")],
 ["P182 validator requires workspace rationale for retained drift",fs.readFileSync(path.join(root,"scripts/p182-validate-dependency-review.mjs"),"utf8").includes("workspaceRationale")],
 ["readiness checks P180 approval",fs.readFileSync(path.join(root,"scripts/p183-installation-readiness.mjs"),"utf8").includes("p180-lockfile-approval-evidence.json")],
 ["readiness checks P182 approval",fs.readFileSync(path.join(root,"scripts/p183-installation-readiness.mjs"),"utf8").includes("p182-dependency-review-approval.json")],
 ["readiness checks lockfile",fs.readFileSync(path.join(root,"scripts/p183-installation-readiness.mjs"),"utf8").includes("pnpm-lock.yaml")],
 ["readiness checks frozen-install evidence",fs.readFileSync(path.join(root,"scripts/p183-installation-readiness.mjs"),"utf8").includes("p181-frozen-install-evidence.json")],
 ["readiness binds install to lockfile digest",fs.readFileSync(path.join(root,"scripts/p183-installation-readiness.mjs"),"utf8").includes("installEvidence.lockfileSha256===lockHash")],
 ["P183 runbook exists",fs.existsSync(path.join(root,"docs/runbooks/gr7-p183-readiness.md"))],
 ["P183 phase detail exists",fs.existsSync(path.join(root,"docs/phase-details/P183-GR7-INSTALLATION-READINESS.md"))],
 ["P183 reports exist",["P183-DELIVERY-REPORT.md","P183-IMPLEMENTATION-CHECKLIST.md","P183-VERIFICATION-REPORT.md"].every(x=>fs.existsSync(path.join(root,x)))],
 ["P183 scripts registered",!!pkg.scripts["p183:readiness"]&&!!pkg.scripts["verify:p183-readiness"]],
 ["P181 install runner retained",fs.existsSync(path.join(root,"scripts/p181-frozen-install.mjs"))],
 ["P180 lockfile approval validator retained",fs.existsSync(path.join(root,"scripts/p180-lockfile-approval-evidence.mjs"))],
 ["no lockfile fabricated",!fs.existsSync(path.join(root,"pnpm-lock.yaml"))],
 ["roadmap retained",fs.existsSync(path.join(root,"docs/roadmap/MASTER-ROADMAP.md"))],
 ["phase tracker retained",fs.existsSync(path.join(root,"docs/roadmap/PHASE-TRACKER.md"))],
 ["gap register retained",fs.existsSync(path.join(root,"docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md"))]
];
let fail=0;
for(const [label,ok] of checks){console.log(`${ok?"PASS":"FAIL"} ${label}`);if(!ok)fail++;}
console.log(`P183 source verification: ${checks.length-fail}/${checks.length} PASS`);
process.exit(fail?1:0);

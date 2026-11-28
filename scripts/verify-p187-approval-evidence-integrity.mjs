#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const report=read("artifacts/p187-approval-evidence-integrity.json");
const inv=read("artifacts/p182-dependency-review-inventory.json");
const p182=read("artifacts/p185-p182-dependency-approval-template.json");
const p180=read("artifacts/p185-p180-lockfile-approval-template.json");
const checks=[
 ["P187 integrity artifact exists",report.phase==="P187"],
 ["inventory semantic digest matches",report.inventory.semanticSha256===inv.inventorySha256],
 ["inventory file digest matches",report.inventory.fileSha256===report.p182.inventoryFileSha256&&report.p182.inventoryFileDigestBound],
 ["P182 template includes all current drift groups",p182.decisions.length===inv.sharedDependencySpecDrifts.length&&inv.sharedDependencySpecDrifts.every(d=>p182.decisions.some(x=>x.package===d.name))],
 ["P180 template includes all current drift groups",p180.reviewedDependencyDifferences.length===inv.sharedDependencySpecDrifts.length&&inv.sharedDependencySpecDrifts.every(d=>p180.reviewedDependencyDifferences.some(x=>x.package===d.name))],
 ["P182 template remains pending",p182.reviewStatus==="PENDING_OWNER_REVIEW"],
 ["P180 template remains pending",p180.reviewStatus==="PENDING_OWNER_REVIEW"],
 ["P180 security confirmations default false",["securityReview","lifecycleScriptsReview","licenseReview","rollbackPlanConfirmed"].every(k=>p180[k]===false)],
 ["no dependency approval fabricated",!fs.existsSync(path.join(root,"artifacts/p182-dependency-review-approval.json"))],
 ["no lockfile approval fabricated",!fs.existsSync(path.join(root,"artifacts/p180-lockfile-approval-evidence.json"))],
 ["no lockfile fabricated",!fs.existsSync(path.join(root,"pnpm-lock.yaml"))],
 ["P187 reports exist",["P187-DELIVERY-REPORT.md","P187-IMPLEMENTATION-CHECKLIST.md","P187-VERIFICATION-REPORT.md"].every(x=>fs.existsSync(path.join(root,x)))],
 ["P187 runbook exists",fs.existsSync(path.join(root,"docs/runbooks/gr7-p187-approval-integrity.md"))],
 ["P187 phase detail exists",fs.existsSync(path.join(root,"docs/phase-details/P187-GR7-APPROVAL-INTEGRITY.md"))],
 ["P187 package scripts registered",read("package.json").scripts["p187:approval-integrity"]==="node scripts/p187-approval-evidence-integrity.mjs"]
];
let failed=0;for(const [name,ok] of checks){console.log(`${ok?"PASS":"FAIL"} ${name}`);if(!ok)failed++;}
console.log(`P187 source verification: ${checks.length-failed}/${checks.length} PASS`);
process.exit(failed?1:0);

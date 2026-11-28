#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const report=read("artifacts/p186-workspace-build-preflight.json");
const p179=fs.readFileSync(path.join(root,"scripts/p179-run-workspace-builds.mjs"),"utf8");
const p181=fs.readFileSync(path.join(root,"scripts/p181-workspace-builds.mjs"),"utf8");
const targets=["@supermarket/api","@supermarket/superadmin","@supermarket/storefront","@supermarket/pos-desktop","@supermarket/customer-mobile"];
const checks=[
 ["P186 preflight artifact exists",report.phase==="P186"],
 ["all five workspaces are represented",report.workspaces.length===5&&targets.every(n=>report.workspaces.some(w=>w.package===n))],
 ["API typecheck and build planned",report.workspaces.find(w=>w.package===targets[0])?.requiredCommands.join(",")==="typecheck,build"],
 ["Superadmin typecheck and build planned",report.workspaces.find(w=>w.package===targets[1])?.requiredCommands.join(",")==="typecheck,build"],
 ["Storefront build planned",report.workspaces.find(w=>w.package===targets[2])?.requiredCommands.includes("build")],
 ["POS build planned",report.workspaces.find(w=>w.package===targets[3])?.requiredCommands.includes("build")],
 ["Customer mobile typecheck only",report.workspaces.find(w=>w.package===targets[4])?.requiredCommands.join(",")==="typecheck"],
 ["every plan command is explicit",report.workspaces.every(w=>w.plan.length===w.requiredCommands.length&&w.plan.every(x=>x.startsWith("corepack pnpm@10.0.0 --filter ")))],
 ["preflight validates dependency approval",report.checks.some(x=>x.id==="dependency-approval")],
 ["preflight validates lockfile approval",report.checks.some(x=>x.id==="lockfile-approval")],
 ["preflight validates frozen install hash chain",report.checks.some(x=>x.id==="frozen-install-evidence")],
 ["P179 runner retains explicit opt-in",p179.includes("P179_BUILD_EXECUTION")],
 ["P181 build gate verifies install and approval hashes",p181.includes("install.approvalEvidenceSha256")&&p181.includes("install.lockfileSha256")],
 ["no execution claimed",report.commandsExecuted.registry===false&&report.commandsExecuted.lockfileGeneration===false&&report.commandsExecuted.install===false&&report.commandsExecuted.build===false],
 ["P186 runbook exists",fs.existsSync(path.join(root,"docs/runbooks/gr7-p186-build-preflight.md"))],
 ["P186 phase detail exists",fs.existsSync(path.join(root,"docs/phase-details/P186-GR7-WORKSPACE-BUILD-PREFLIGHT.md"))],
 ["P186 reports exist",["P186-DELIVERY-REPORT.md","P186-IMPLEMENTATION-CHECKLIST.md","P186-VERIFICATION-REPORT.md"].every(x=>fs.existsSync(path.join(root,x)))],
 ["P186 package scripts registered",read("package.json").scripts["p186:build-preflight"]==="node scripts/p186-workspace-build-preflight.mjs"]
];
let failed=0;for(const [name,ok] of checks){console.log(`${ok?"PASS":"FAIL"} ${name}`);if(!ok)failed++;}
console.log(`P186 source verification: ${checks.length-failed}/${checks.length} PASS`);
process.exit(failed?1:0);

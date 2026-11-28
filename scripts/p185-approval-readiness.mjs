#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const exists=p=>fs.existsSync(path.join(root,p));
const hash=p=>crypto.createHash("sha256").update(fs.readFileSync(path.join(root,p))).digest("hex");
const run=p=>{const r=spawnSync(process.execPath,[path.join(root,p)],{cwd:root,encoding:"utf8"});let parsed;try{parsed=JSON.parse(r.stdout)}catch{parsed={status:"ERROR",exitCode:r.status,stderr:r.stderr}}return parsed};
const inventoryPath="artifacts/p182-dependency-review-inventory.json";
const inventory=JSON.parse(fs.readFileSync(path.join(root,inventoryPath),"utf8"));
const p182=run("scripts/p182-validate-dependency-review.mjs");
const p180=run("scripts/p180-lockfile-approval-evidence.mjs");
const lockPresent=exists("pnpm-lock.yaml");
const p182Template=exists("artifacts/p185-p182-dependency-approval-template.json");
const p180Template=exists("artifacts/p185-p180-lockfile-approval-template.json");
const workspaces=["backend/api","apps/superadmin","apps/storefront","apps/pos-desktop","apps/customer-mobile"];
const result={
 phase:"P185",generatedAt:new Date().toISOString(),
 status:p182.status==="PASS"&&p180.status==="PASS"?"APPROVALS_COMPLETE":"OWNER_ACTION_REQUIRED",
 dependencyReview:{status:p182.status,drifts:inventory.sharedDependencySpecDrifts.length,inventorySha256:inventory.inventorySha256,approvalTemplatePresent:p182Template},
 lockfileReview:{status:p180.status,lockfilePresent:lockPresent,approvalTemplatePresent:p180Template},
 workspaces:workspaces.map(workspace=>({workspace,dependenciesInstalled:exists(`${workspace}/node_modules`)})),
 gates:{
  dependencyApproval:p182.status==="PASS",
  lockfileAndOwnerApproval:p180.status==="PASS",
  frozenInstallEvidence:exists("artifacts/p181-frozen-install-evidence.json"),
  registryResolutionPerformed:false,
  buildExecutionPerformed:false
 },
 safety:"This tool never approves decisions, accesses a registry, generates a lockfile, installs dependencies or runs builds.",
 nextAction:p182.status!=="PASS"?"Owner completes P182 approval template and validates it.":p180.status!=="PASS"?"Owner authorizes registry, generates lockfile and completes P180 approval.":"Run frozen install and build gates after reviewing approvals.",
 evidence:{inventoryFileSha256:hash(inventoryPath)}
};
fs.writeFileSync(path.join(root,"artifacts/p185-approval-readiness.json"),JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result,null,2));
process.exit(result.status==="APPROVALS_COMPLETE"?0:2);

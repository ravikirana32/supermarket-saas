#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const pkg=read("package.json"),audit=read("artifacts/p190-approval-package-audit.json"),template=read("artifacts/p190-lockfile-generation-authorization-template.json");
const checks=[
 ["P190 audit exists and is structurally valid",audit.phase==="P190"&&audit.approval&&audit.checks],
 ["authorization template remains pending",template.status==="PENDING_OWNER_AUTHORIZATION"],
 ["network access remains disabled in template",template.networkAccessApproved===false],
 ["lockfile overwrite remains disabled in template",template.lockfileOverwriteApproved===false],
 ["rollback confirmation remains false until owner review",template.rollbackPlanConfirmed===false],
 ["audit never performs registry/lockfile/install/build operations",["registryResolutionPerformed","lockfileGenerationPerformed","installationPerformed","buildsPerformed"].every(k=>audit.checks[k]===false)],
 ["generation gate exists and is opt-in",fs.existsSync(path.join(root,"scripts/p190-lockfile-generation-gate.mjs"))&&fs.readFileSync(path.join(root,"scripts/p190-lockfile-generation-gate.mjs"),"utf8").includes("P190_LOCKFILE_GENERATION")],
 ["generation gate refuses overwriting existing lockfile",fs.readFileSync(path.join(root,"scripts/p190-lockfile-generation-gate.mjs"),"utf8").includes("Refusing overwrite")],
 ["generation receipt is pending P180 review",fs.readFileSync(path.join(root,"scripts/p190-lockfile-generation-gate.mjs"),"utf8").includes("GENERATED_PENDING_REVIEW")],
 ["P190 contract tests exist",fs.existsSync(path.join(root,"scripts/p190-contract.test.mjs"))],
 ["P190 runbook exists",fs.existsSync(path.join(root,"docs/runbooks/gr7-p190-lockfile-handoff.md"))],
 ["P190 phase detail exists",fs.existsSync(path.join(root,"docs/phase-details/P190-GR7-LOCKFILE-HANDOFF.md"))],
 ["P190 reports exist",["P190-DELIVERY-REPORT.md","P190-IMPLEMENTATION-CHECKLIST.md","P190-VERIFICATION-REPORT.md"].every(x=>fs.existsSync(path.join(root,x)))],
 ["P190 package scripts registered",pkg.scripts["p190:approval-audit"]==="node scripts/p190-approval-package-audit.mjs"&&pkg.scripts["p190:validate-authorization"]==="node scripts/p190-validate-generation-authorization.mjs"&&pkg.scripts["p190:generate-lockfile"]==="node scripts/p190-lockfile-generation-gate.mjs"&&pkg.scripts["p190:test-contract"]==="node --test scripts/p190-contract.test.mjs"]
];
let failed=0;for(const [n,ok] of checks){console.log(`${ok?"PASS":"FAIL"} ${n}`);if(!ok)failed++}
console.log(`P190 source verification: ${checks.length-failed}/${checks.length} PASS`);
process.exit(failed?1:0);

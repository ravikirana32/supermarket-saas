#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const audit=read("artifacts/p188-approval-evidence-audit.json");
const pkg=read("package.json");
const checks=[
 ["P188 audit artifact current",audit.phase==="P188"&&audit.status==="CURRENT"],
 ["all five dependency drift groups mapped",audit.affectedDependencyWorkspaces.length===5],
 ["affected workspace sets are nonempty",audit.affectedDependencyWorkspaces.every(x=>x.workspaces.length>0)],
 ["all eight validator hardening requirements pass",audit.validatorRequirements.length===8&&audit.validatorRequirements.every(x=>x.status==="PASS")],
 ["P182 validator requires exact workspace rationales",audit.validatorRequirements[0].status==="PASS"],
 ["P182 validator rejects duplicate workspace rationale",audit.validatorRequirements[1].status==="PASS"],
 ["P180 validator requires exact drift coverage",audit.validatorRequirements[3].status==="PASS"],
 ["P180 validator enforces strict timestamp",audit.validatorRequirements[4].status==="PASS"],
 ["P180 validator validates lockfile digest",audit.validatorRequirements[5].status==="PASS"],
 ["P188 regression harness exists",fs.existsSync(path.join(root,"scripts/p188-approval-validator-regression.mjs"))],
 ["P188 runbook exists",fs.existsSync(path.join(root,"docs/runbooks/gr7-p188-approval-validation.md"))],
 ["P188 phase detail exists",fs.existsSync(path.join(root,"docs/phase-details/P188-GR7-APPROVAL-VALIDATION.md"))],
 ["P188 reports exist",["P188-DELIVERY-REPORT.md","P188-IMPLEMENTATION-CHECKLIST.md","P188-VERIFICATION-REPORT.md"].every(x=>fs.existsSync(path.join(root,x)))],
 ["P188 package scripts registered",pkg.scripts["p188:approval-audit"]==="node scripts/p188-approval-evidence-audit.mjs"&&pkg.scripts["p188:test-approval-validators"]==="node scripts/p188-approval-validator-regression.mjs"]
];
let failed=0;for(const [name,ok] of checks){console.log(`${ok?"PASS":"FAIL"} ${name}`);if(!ok)failed++;}
console.log(`P188 source verification: ${checks.length-failed}/${checks.length} PASS`);
process.exit(failed?1:0);

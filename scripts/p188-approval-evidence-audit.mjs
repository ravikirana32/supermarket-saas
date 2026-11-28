#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),"utf8"));
const hash=p=>crypto.createHash("sha256").update(fs.readFileSync(path.join(root,p))).digest("hex");
const inventoryPath="artifacts/p182-dependency-review-inventory.json";
const inventory=read(inventoryPath);
const drifts=inventory.sharedDependencySpecDrifts??[];
const affected=drifts.map(d=>({dependency:d.name,workspaces:[...new Set((d.declarations??[]).map(x=>x.package))].sort(),specs:[...d.distinctSpecs].sort()}));
const p182=fs.readFileSync(path.join(root,"scripts/p182-validate-dependency-review.mjs"),"utf8");
const p180=fs.readFileSync(path.join(root,"scripts/p180-lockfile-approval-evidence.mjs"),"utf8");
const errors=[];
for(const drift of affected)if(!drift.workspaces.length)errors.push(`No affected workspace mapped for ${drift.dependency}`);
const requirements=[
 ["P182 exact affected workspace set",p182.includes("expectedWorkspaces")&&p182.includes("actualWorkspaces")&&p182.includes("must contain exactly one rationale")],
 ["P182 duplicate workspace rationale rejection",p182.includes("new Set(actualWorkspaces)")],
 ["P182 spec selection bound to inventory",p182.includes("drift.distinctSpecs.includes(d.selectedSpec)")],
 ["P180 exact dependency review set",p180.includes("reviewedDependencyDifferences must contain exactly one decision")],
 ["P180 strict timezone-qualified timestamp",p180.includes("valid timezone-qualified ISO-8601 timestamp")],
 ["P180 lockfile SHA-256 format",p180.includes("lowercase SHA-256 digest")],
 ["P180 registry path/query/fragment rejection",p180.includes("registryOrigin must be an origin without a path")&&p180.includes("query or fragment")],
 ["P180 credential scan retained",p180.includes("credentialPattern")]
];
for(const [name,ok] of requirements)if(!ok)errors.push(`Missing validator requirement: ${name}`);
const result={
 phase:"P188",generatedAt:new Date().toISOString(),status:errors.length?"INVALID":"CURRENT",
 inventory:{semanticSha256:inventory.inventorySha256,fileSha256:hash(inventoryPath),driftCount:drifts.length,declarationCount:drifts.reduce((n,d)=>n+d.declarations.length,0)},
 affectedDependencyWorkspaces:affected,validatorRequirements:requirements.map(([name,ok])=>({name,status:ok?"PASS":"FAIL"})),
 errors,scope:"Static validator hardening and inventory-derived approval coverage; does not approve dependencies or certify a lockfile."
};
fs.writeFileSync(path.join(root,"artifacts/p188-approval-evidence-audit.json"),JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify(result,null,2));
process.exit(errors.length?1:0);

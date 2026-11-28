#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const inventoryPath=path.join(root,"artifacts/p182-dependency-review-inventory.json");
const outputPath=path.join(root,"artifacts/p184-dependency-closure-audit.json");
const errors=[];
const hash=(p)=>crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
if(!fs.existsSync(inventoryPath)) throw new Error("P182 inventory missing; regenerate it before P184 audit.");
const inventory=JSON.parse(fs.readFileSync(inventoryPath,"utf8"));
const declarations=[];
for(const drift of inventory.sharedDependencySpecDrifts??[]) {
  const seen=new Set();
  for(const row of drift.declarations??[]) {
    const key=`${row.path}:${row.section}:${row.spec}`;
    if(seen.has(key)) errors.push(`Duplicate declaration row for ${drift.name}: ${key}`);
    seen.add(key);
    const manifestPath=path.join(root,row.path);
    if(!fs.existsSync(manifestPath)){errors.push(`Manifest missing: ${row.path}`);continue;}
    const manifest=JSON.parse(fs.readFileSync(manifestPath,"utf8"));
    if(manifest[row.section]?.[drift.name]!==row.spec)
      errors.push(`Inventory stale for ${drift.name} in ${row.path}; regenerate P182 inventory`);
    declarations.push({dependency:drift.name,workspace:manifest.name??row.path,path:row.path,section:row.section,spec:row.spec});
  }
}
const result={
 phase:"P184",
 generatedAt:new Date().toISOString(),
 inventorySha256:inventory.inventorySha256,
 inventoryFileSha256:hash(inventoryPath),
 driftCount:(inventory.sharedDependencySpecDrifts??[]).length,
 declarationCount:declarations.length,
 declarations,
 status:errors.length?"STALE_OR_INVALID":"CURRENT",
 errors,
 limitations:"Source declaration closure only; does not resolve package versions, peer dependencies, security advisories, licenses or build compatibility."
};
fs.writeFileSync(outputPath,JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify({phase:result.phase,status:result.status,driftCount:result.driftCount,declarationCount:result.declarationCount,errors:result.errors,output:"artifacts/p184-dependency-closure-audit.json"},null,2));
process.exit(errors.length?1:0);

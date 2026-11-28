#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dirs = ["apps", "backend", "packages"];
const manifests = [];
function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a,b)=>a.name.localeCompare(b.name))) {
    if (["node_modules",".git","dist","build","coverage"].includes(entry.name)) continue;
    const full = path.join(dir,entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name === "package.json") manifests.push(full);
  }
}
for (const dir of dirs) walk(path.join(root,dir));
manifests.push(path.join(root,"package.json"));
const records = [];
const uses = new Map();
for (const full of [...new Set(manifests)].sort()) {
  const rel = path.relative(root,full).split(path.sep).join("/");
  const pkg = JSON.parse(fs.readFileSync(full,"utf8"));
  records.push({path:rel,name:pkg.name ?? null});
  for (const section of ["dependencies","devDependencies","optionalDependencies","peerDependencies"]) {
    for (const [name,spec] of Object.entries(pkg[section] ?? {})) {
      if (!uses.has(name)) uses.set(name,[]);
      uses.get(name).push({package:pkg.name ?? rel,path:rel,section,spec});
    }
  }
}
const drifts = [...uses.entries()].filter(([,list])=>new Set(list.map(x=>x.spec)).size>1)
  .sort(([a],[b])=>a.localeCompare(b))
  .map(([name,list])=>({name,distinctSpecs:[...new Set(list.map(x=>x.spec))].sort(),declarations:list.sort((a,b)=>a.path.localeCompare(b.path))}));
const inventoryHash = crypto.createHash("sha256").update(JSON.stringify(records)).digest("hex");
const payload = {
  phase:"P182",
  generatedAt:new Date().toISOString(),
  packageManager:JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8")).packageManager ?? null,
  packageManifestCount:records.length,
  dependencyNameCount:uses.size,
  sharedDependencySpecDriftCount:drifts.length,
  packageManifests:records,
  sharedDependencySpecDrifts:drifts,
  inventorySha256:inventoryHash,
  interpretation:"Declaration-level inventory only. It does not prove resolved versions, peer compatibility, security advisories or build success."
};
const out=path.join(root,"artifacts/p182-dependency-review-inventory.json");
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,JSON.stringify(payload,null,2)+"\n");
console.log(JSON.stringify({
  phase:"P182",packageManifestCount:records.length,dependencyNameCount:uses.size,
  sharedDependencySpecDriftCount:drifts.length,inventorySha256:inventoryHash,
  driftPackages:drifts.map(x=>x.name),output:"artifacts/p182-dependency-review-inventory.json"
},null,2));

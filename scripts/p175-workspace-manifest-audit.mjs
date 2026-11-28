import { readFile, readdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root=resolve(fileURLToPath(new URL("../",import.meta.url)));
const errors=[],packages=[];
const readJson=async path=>JSON.parse(await readFile(path,"utf8"));
async function walk(dir){
 let entries=[];
 try{entries=await readdir(dir,{withFileTypes:true});}catch{return;}
 for(const entry of entries){
  if(entry.name==="node_modules"||entry.name===".git"||entry.name==="dist"||entry.name==="build") continue;
  const path=join(dir,entry.name);
  if(entry.isDirectory()) await walk(path);
  else if(entry.name==="package.json") packages.push(path);
 }
}
await walk(root);
const manifests=[];
for(const path of packages){
 try{
  const data=await readJson(path);
  manifests.push({path:path.slice(root.length+1),data});
 }catch{errors.push(`INVALID_PACKAGE_JSON:${path.slice(root.length+1)}`);}
}
const names=new Map();
for(const {path,data} of manifests){
 if(!data.name) errors.push(`PACKAGE_NAME_MISSING:${path}`);
 else if(names.has(data.name)) errors.push(`DUPLICATE_PACKAGE_NAME:${data.name}`);
 else names.set(data.name,path);
 if(data.packageManager&&path!=="package.json") errors.push(`PACKAGE_MANAGER_MUST_BE_ROOT_ONLY:${path}`);
}
const rootManifest=manifests.find(x=>x.path==="package.json")?.data;
if(rootManifest?.packageManager!=="pnpm@10.0.0") errors.push("ROOT_PACKAGE_MANAGER_MUST_BE_PNPM_10_0_0");
const workspace=await readFile(resolve(root,"pnpm-workspace.yaml"),"utf8");
for(const required of ["apps/*","backend/*","packages/*"]) if(!workspace.includes(required)) errors.push(`WORKSPACE_GLOB_MISSING:${required}`);
const lockfileExists=await (async()=>{try{await readFile(resolve(root,"pnpm-lock.yaml"));return true;}catch{return false;}})();
const summary={
 phase:"P175",
 workspacePackageCount:manifests.length,
 namedPackageCount:names.size,
 rootPackageManager:rootManifest?.packageManager??null,
 workspaceLockfileExpected:true,
 lockfilePresent:lockfileExists,
 manifestsSha256:createHash("sha256").update(manifests.map(x=>`${x.path}:${JSON.stringify(x.data)}`).sort().join("\n")).digest("hex"),
 errors
};
console.log(JSON.stringify(summary,null,2));
if(errors.length) process.exitCode=1;
else if(!lockfileExists){
 console.log("BLOCKED: workspace manifests are structurally consistent, but pnpm-lock.yaml is absent; dependency resolution/install is not reproducible yet.");
 process.exitCode=2;
}else{
 console.log("PASS: workspace manifests and shared lockfile are present.");
}

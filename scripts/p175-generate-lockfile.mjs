import { spawnSync } from "node:child_process";
import { access, readFile, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root=resolve(fileURLToPath(new URL("../",import.meta.url)));
if(process.env.P175_LOCKFILE_GENERATION!=="1"){
 console.log("SKIP: set P175_LOCKFILE_GENERATION=1 only after dependency changes and network access are approved.");
 process.exit(0);
}
const pkg=JSON.parse(await readFile(resolve(root,"package.json"),"utf8"));
if(pkg.packageManager!=="pnpm@10.0.0") throw new Error("Unexpected package manager; expected pnpm@10.0.0.");
try{await access(resolve(root,"pnpm-lock.yaml"),constants.F_OK);throw new Error("pnpm-lock.yaml already exists; refusing to overwrite it.");}
catch(error){if(error.message.includes("already exists"))throw error;}
const result=spawnSync("corepack",["pnpm@10.0.0","install","--lockfile-only","--ignore-scripts"],{
 cwd:root,encoding:"utf8",stdio:"inherit",timeout:10*60*1000,env:process.env
});
if(result.error) throw new Error(`Corepack pnpm could not start: ${result.error.message}`);
if(result.status!==0) throw new Error(`Lockfile generation failed with exit ${result.status}. Review resolver output; no dependency installation or scripts were requested.`);
await access(resolve(root,"pnpm-lock.yaml"),constants.F_OK);
console.log("Generated pnpm-lock.yaml. Review every resolved version, peer warning and registry source before committing; do not treat generation alone as approval.");

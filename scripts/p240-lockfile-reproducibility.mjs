import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
export function auditLockfile(root=process.cwd()){
 const manifest=JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8"));
 const lockPath=path.join(root,"pnpm-lock.yaml");
 const errors=[];
 if(manifest.packageManager!=="pnpm@10.0.0")errors.push("PNPM_VERSION_NOT_PINNED");
 if(!fs.existsSync(lockPath))return {phase:"P240",status:"MISSING",errors:[...errors,"LOCKFILE_MISSING"],valid:false};
 const bytes=fs.readFileSync(lockPath),text=bytes.toString("utf8");
 const version=text.match(/^lockfileVersion:\s*['"]?([^'"\s]+)['"]?/m)?.[1]??null;
 const importers=text.match(/^importers:\s*$/m);
 const importerRoot=text.match(/^  \.\s*:/m);
 if(version!=="9.0")errors.push("LOCKFILE_VERSION_UNSUPPORTED");
 if(!importers||!importerRoot)errors.push("LOCKFILE_IMPORTER_ROOT_MISSING");
 if(!text.endsWith("\n"))errors.push("LOCKFILE_NOT_NEWLINE_TERMINATED");
 return {phase:"P240",status:"PRESENT",lockfileVersion:version,rootImporterPresent:Boolean(importerRoot),bytes:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex"),errors,valid:errors.length===0};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const r=auditLockfile();console.log(JSON.stringify(r,null,2));
 if(process.argv.includes("--strict")&&!r.valid)process.exitCode=1;
}

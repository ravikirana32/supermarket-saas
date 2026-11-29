import fs from "node:fs";import path from "node:path";import {createHash} from "node:crypto";import {fileURLToPath} from "node:url";
export function verifyBackupArtifact(file){
 const errors=[];const resolved=path.resolve(file);
 let info;try{info=fs.lstatSync(resolved);}catch{return {phase:"P244",valid:false,errors:["BACKUP_FILE_MISSING"]};}
 if(info.isSymbolicLink()||!info.isFile())errors.push("BACKUP_NOT_REGULAR_FILE");
 if((info.mode&0o077)!==0)errors.push("BACKUP_PERMISSIONS_TOO_BROAD");
 if(info.size<34)errors.push("BACKUP_FILE_TRUNCATED");
 const bytes=fs.readFileSync(resolved);
 if(bytes.subarray(0,5).toString()!=="SMBK1")errors.push("BACKUP_ENCRYPTED_HEADER_INVALID");
 const sidecarPath=resolved+".sha256";
 let expected="";try{expected=fs.readFileSync(sidecarPath,"utf8").trim().split(/\s+/)[0];}catch{errors.push("BACKUP_CHECKSUM_SIDECAR_MISSING");}
 const actual=createHash("sha256").update(bytes).digest("hex");
 if(!/^[a-f0-9]{64}$/i.test(expected)||expected!==actual)errors.push("BACKUP_CHECKSUM_MISMATCH");
 return {phase:"P244",valid:errors.length===0,file:path.basename(resolved),bytes:info.size,sha256:actual,encryptedHeaderValid:bytes.subarray(0,5).toString()==="SMBK1",errors};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){const file=process.argv[2];if(!file){console.error("Usage: node scripts/p244-backup-evidence.mjs FILE.smbak");process.exitCode=2;}else{const r=verifyBackupArtifact(file);console.log(JSON.stringify(r,null,2));if(!r.valid)process.exitCode=1;}}

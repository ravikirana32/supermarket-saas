import {spawn} from "node:child_process";
import {createCipheriv,createDecipheriv,createHash,randomBytes} from "node:crypto";
import {createReadStream,createWriteStream} from "node:fs";
import {appendFile,mkdir,open,readFile,rm,stat,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve,basename} from "node:path";
import {pipeline} from "node:stream/promises";

export function parseDatabaseUrl(value){
 const u=new URL(value);
 if(!["postgres:","postgresql:"].includes(u.protocol)||!u.hostname||!u.pathname.slice(1))throw new Error("P228_INVALID_DATABASE_URL");
 return {host:u.hostname,port:u.port||"5432",database:decodeURIComponent(u.pathname.slice(1)),user:decodeURIComponent(u.username),password:decodeURIComponent(u.password)};
}
export function deriveBackupKey(value){
 if(!value)throw new Error("P228_BACKUP_ENCRYPTION_KEY_REQUIRED");
 const key=/^[a-f0-9]{64}$/i.test(value)?Buffer.from(value,"hex"):Buffer.from(value,"base64");
 if(key.length!==32)throw new Error("P228_BACKUP_ENCRYPTION_KEY_MUST_BE_32_BYTES");
 return key;
}
export function validateRestoreTarget(value){
 const db=parseDatabaseUrl(value);
 if(!["127.0.0.1","localhost","::1"].includes(db.host)||!/(?:_restore|_restore_test|_ci|_test)$/i.test(db.database))throw new Error("P228_RESTORE_TARGET_MUST_BE_LOOPBACK_DISPOSABLE_DATABASE");
 return db;
}
function pgEnv(db){return {...process.env,PGHOST:db.host,PGPORT:db.port,PGDATABASE:db.database,PGUSER:db.user,PGPASSWORD:db.password,PGCONNECT_TIMEOUT:"10"};}
function runTool(command,args,env){
 return new Promise((resolvePromise,reject)=>{
  const child=spawn(command,args,{env,stdio:["ignore","ignore","pipe"]});let stderr="";
  child.stderr.on("data",chunk=>{if(stderr.length<4000)stderr+=chunk.toString();});
  child.once("error",error=>reject(new Error(`P228_${command.toUpperCase()}_START_FAILED: ${error.message}`)));
  child.once("close",code=>code===0?resolvePromise():reject(new Error(`P228_${command.toUpperCase()}_FAILED_EXIT_${code}: ${stderr.slice(0,1000)}`)));
 });
}
async function checksum(file){const hash=createHash("sha256");for await(const chunk of createReadStream(file))hash.update(chunk);return hash.digest("hex");}
function waitForChild(child,command,getStderr){
 return new Promise((resolvePromise,reject)=>{
  child.once("error",error=>reject(new Error(`P228_${command}_START_FAILED: ${error.message}`)));
  child.once("close",code=>code===0?resolvePromise():reject(new Error(`P228_${command}_FAILED_EXIT_${code}: ${getStderr().slice(0,1000)}`)));
 });
}
export async function createEncryptedBackup({databaseUrl=process.env.DATABASE_URL,backupDir=process.env.BACKUP_DIR??"./backups",backupName=process.env.BACKUP_NAME??`supermarket-${new Date().toISOString().replace(/[:.]/g,"-")}.smbak`,encryptionKey=process.env.BACKUP_ENCRYPTION_KEY,approved=process.env.BACKUP_APPROVED}={}){
 if(approved!=="true")throw new Error("P228_BACKUP_REQUIRES_BACKUP_APPROVED_TRUE");
 if(!/^[A-Za-z0-9._-]+\.smbak$/.test(backupName))throw new Error("P228_INVALID_BACKUP_NAME");
 const db=parseDatabaseUrl(databaseUrl),key=deriveBackupKey(encryptionKey),dir=resolve(backupDir);await mkdir(dir,{recursive:true,mode:0o700});
 const file=join(dir,backupName),sidecarFile=file+".sha256",iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,iv);
 const child=spawn("pg_dump",["--format=custom","--no-owner","--no-acl","--host",db.host,"--port",db.port,"--username",db.user,"--dbname",db.database],{env:pgEnv(db),stdio:["ignore","pipe","pipe"]});
 let stderr="",fileCreated=false,sidecarCreated=false;child.stderr.on("data",c=>{if(stderr.length<4000)stderr+=c.toString();});
 const exit=waitForChild(child,"PG_DUMP",()=>stderr);
 const out=createWriteStream(file,{flags:"wx",mode:0o600});
 try{
  await new Promise((resolvePromise,reject)=>{out.once("open",resolvePromise);out.once("error",reject);});
  fileCreated=true;
  if(!out.write(Buffer.concat([Buffer.from("SMBK1"),iv])))await new Promise((resolvePromise,reject)=>{out.once("drain",resolvePromise);out.once("error",reject);});
  await Promise.all([pipeline(child.stdout,cipher,out),exit]);
  await appendFile(file,cipher.getAuthTag(),{mode:0o600});
  const digest=await checksum(file);
  await writeFile(sidecarFile,`${digest}  ${basename(file)}\n`,{mode:0o600,flag:"wx"});sidecarCreated=true;
  return {file,sha256:digest,encrypted:true,database:db.database};
 }catch(error){
  if(child.exitCode===null&&child.signalCode===null)child.kill("SIGTERM");
  await Promise.allSettled([exit]);
  if(fileCreated)await rm(file,{force:true});
  if(sidecarCreated)await rm(sidecarFile,{force:true});
  throw error;
 }
}
export async function restoreEncryptedBackup({databaseUrl=process.env.DATABASE_URL,backupFile=process.env.BACKUP_FILE,backupDir=process.env.BACKUP_DIR??"./backups",encryptionKey=process.env.BACKUP_ENCRYPTION_KEY,approved=process.env.RESTORE_APPROVED}={}){
 if(approved!=="true")throw new Error("P228_RESTORE_REQUIRES_RESTORE_APPROVED_TRUE");
 const db=validateRestoreTarget(databaseUrl),key=deriveBackupKey(encryptionKey),dir=resolve(backupDir),file=resolve(backupFile??"");
 if(!file.startsWith(dir+"/")||!file.endsWith(".smbak"))throw new Error("P228_BACKUP_FILE_OUTSIDE_BACKUP_DIR");
 const sidecar=(await readFile(file+".sha256","utf8")).trim().split(/\s+/)[0],actual=await checksum(file);
 if(!/^[a-f0-9]{64}$/i.test(sidecar)||sidecar!==actual)throw new Error("P228_BACKUP_CHECKSUM_MISMATCH");
 const info=await stat(file);if(info.size<34)throw new Error("P228_BACKUP_FILE_TRUNCATED");
 const handle=await open(file,"r");const header=Buffer.alloc(17),tag=Buffer.alloc(16);
 try{await handle.read(header,0,17,0);await handle.read(tag,0,16,info.size-16);}finally{await handle.close();}
 if(header.subarray(0,5).toString()!=="SMBK1")throw new Error("P228_BACKUP_FORMAT_INVALID");
 const decipher=createDecipheriv("aes-256-gcm",key,header.subarray(5,17));decipher.setAuthTag(tag);
 const temp=join(tmpdir(),`p228-restore-${randomBytes(12).toString("hex")}.dump`);
 try{
  await pipeline(createReadStream(file,{start:17,end:info.size-17}),decipher,createWriteStream(temp,{flags:"wx",mode:0o600}));
  await runTool("pg_restore",["--clean","--if-exists","--no-owner","--no-acl","--exit-on-error","--host",db.host,"--port",db.port,"--username",db.user,"--dbname",db.database,temp],pgEnv(db));
  return {restored:true,database:db.database,sourceSha256:actual,encrypted:true};
 }finally{await rm(temp,{force:true});}
}
if(process.argv[1]&&process.argv[1].endsWith("postgres-backup.mjs")){
 const mode=process.argv[2];
 try{const result=mode==="backup"?await createEncryptedBackup():mode==="restore"?await restoreEncryptedBackup():(()=>{throw new Error("Usage: postgres-backup.mjs backup|restore")})();console.log(JSON.stringify(result));}
 catch(error){console.error(error.message);process.exitCode=1;}
}

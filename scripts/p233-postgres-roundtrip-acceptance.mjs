import {spawnSync} from "node:child_process";
import {randomUUID} from "node:crypto";
import {rm} from "node:fs/promises";
import {join,resolve} from "node:path";
import {createEncryptedBackup,restoreEncryptedBackup,parseDatabaseUrl,validateRestoreTarget} from "./postgres-backup.mjs";
function pgEnvironment(db){return {...process.env,PGHOST:db.host,PGPORT:db.port,PGDATABASE:db.database,PGUSER:db.user,PGPASSWORD:db.password,PGCONNECT_TIMEOUT:"10"};}
function psql(db,sql){const result=spawnSync("psql",["--no-psqlrc","--set","ON_ERROR_STOP=1","--tuples-only","--no-align","--command",sql],{env:pgEnvironment(db),encoding:"utf8",timeout:30000,windowsHide:true});if(result.error||result.status!==0)throw new Error(`P233_PSQL_FAILED: ${(result.stderr||result.error?.message||"unknown error").slice(0,1000)}`);return (result.stdout??"").trim();}
export async function runPostgresRoundTrip({sourceUrl=process.env.DATABASE_URL,targetUrl=process.env.RESTORE_DATABASE_URL,backupDir=process.env.BACKUP_DIR??"/tmp/p233-backups",encryptionKey=process.env.BACKUP_ENCRYPTION_KEY,backupApproved=process.env.BACKUP_APPROVED,restoreApproved=process.env.RESTORE_APPROVED,executePsql=psql,backup=createEncryptedBackup,restore=restoreEncryptedBackup}={}){
 if(backupApproved!=="true"||restoreApproved!=="true")throw new Error("P233_REQUIRES_EXPLICIT_BACKUP_AND_RESTORE_APPROVAL");
 const source=parseDatabaseUrl(sourceUrl),target=validateRestoreTarget(targetUrl);if(source.database===target.database)throw new Error("P233_SOURCE_AND_RESTORE_DATABASE_MUST_DIFFER");
 const id=randomUUID().replace(/-/g,""),table=`p233_roundtrip_${id.slice(0,16)}`,marker=`verified-${id}`,fileName=`p233-${id}.smbak`,file=join(resolve(backupDir),fileName);let created=false;
 try{await executePsql(source,`CREATE TABLE public.${table} (marker text PRIMARY KEY); INSERT INTO public.${table}(marker) VALUES ('${marker}');`);created=true;
 const result=await backup({databaseUrl:sourceUrl,backupDir,backupName:fileName,encryptionKey,approved:"true"});
 await restore({databaseUrl:targetUrl,backupDir,backupFile:result.file,encryptionKey,approved:"true"});
 const restored=await executePsql(target,`SELECT marker FROM public.${table} LIMIT 1;`);if(restored!==marker)throw new Error("P233_RESTORED_SENTINEL_MISMATCH");
 return {passed:true,sourceDatabase:source.database,targetDatabase:target.database,backupSha256:result.sha256,sentinelVerified:true};
 }finally{if(created){await executePsql(source,`DROP TABLE IF EXISTS public.${table};`).catch(()=>{});await executePsql(target,`DROP TABLE IF EXISTS public.${table};`).catch(()=>{});}await rm(file,{force:true});await rm(file+".sha256",{force:true});}
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1]){try{console.log(JSON.stringify(await runPostgresRoundTrip(),null,2));}catch(error){console.error(error.message);process.exitCode=1;}}

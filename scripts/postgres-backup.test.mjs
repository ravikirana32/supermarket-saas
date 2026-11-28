import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,mkdir,writeFile,readFile,chmod,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createEncryptedBackup,restoreEncryptedBackup,deriveBackupKey,parseDatabaseUrl,validateRestoreTarget} from "./postgres-backup.mjs";

const KEY="a".repeat(64);
async function fakePostgresTools(t){
 const root=await mkdtemp(join(tmpdir(),"p228-tools-")),bin=join(root,"bin");await mkdir(bin);
 const dump=join(bin,"pg_dump"),restore=join(bin,"pg_restore");
 await writeFile(dump,"#!/bin/sh\nprintf 'fake-postgres-custom-dump'\n");await writeFile(restore,"#!/bin/sh\nlast=\"\"\nfor arg in \"$@\"; do last=\"$arg\"; done\ntest -s \"$last\"\n");
 await chmod(dump,0o700);await chmod(restore,0o700);
 const old=process.env.PATH;process.env.PATH=bin+":"+old;
 t.after(async()=>{process.env.PATH=old;await rm(root,{recursive:true,force:true});});
 return root;
}
test("P228 parses PostgreSQL connection details without losing URL-decoded credentials",()=>{
 const db=parseDatabaseUrl("postgres://app:secret%40pass@127.0.0.1:5432/supermarket_test");
 assert.deepEqual({host:db.host,port:db.port,database:db.database,user:db.user,password:db.password},{host:"127.0.0.1",port:"5432",database:"supermarket_test",user:"app",password:"secret@pass"});
});
test("P228 requires a 32-byte encryption key",()=>{
 assert.throws(()=>deriveBackupKey("short"),/32_BYTES/);
 assert.equal(deriveBackupKey(KEY).length,32);
});
test("P228 refuses restore to production or non-loopback databases",()=>{
 assert.throws(()=>validateRestoreTarget("postgres://u:p@db.example.com:5432/supermarket_restore"),/LOOPBACK_DISPOSABLE/);
 assert.throws(()=>validateRestoreTarget("postgres://u:p@127.0.0.1:5432/supermarket"),/LOOPBACK_DISPOSABLE/);
 assert.equal(validateRestoreTarget("postgres://u:p@127.0.0.1:5432/supermarket_restore_test").database,"supermarket_restore_test");
});
test("P231 creates an authenticated encrypted backup and restores through pg_restore",async t=>{
 const tools=await fakePostgresTools(t),dir=join(tools,"backups");
 const backup=await createEncryptedBackup({databaseUrl:"postgres://app:pw@127.0.0.1:5432/supermarket_ci",backupDir:dir,backupName:"roundtrip.smbak",encryptionKey:KEY,approved:"true"});
 assert.equal(backup.encrypted,true);assert.match(backup.sha256,/^[a-f0-9]{64}$/);
 const restored=await restoreEncryptedBackup({databaseUrl:"postgres://app:pw@127.0.0.1:5432/supermarket_restore_ci",backupDir:dir,backupFile:backup.file,encryptionKey:KEY,approved:"true"});
 assert.equal(restored.restored,true);assert.equal(restored.sourceSha256,backup.sha256);
});
test("P231 refuses to overwrite an existing backup and preserves the original",async t=>{
 const tools=await fakePostgresTools(t),dir=join(tools,"backups");await mkdir(dir);
 const file=join(dir,"existing.smbak");await writeFile(file,"original");
 await assert.rejects(createEncryptedBackup({databaseUrl:"postgres://app:pw@127.0.0.1:5432/supermarket_ci",backupDir:dir,backupName:"existing.smbak",encryptionKey:KEY,approved:"true"}));
 assert.equal(await readFile(file,"utf8"),"original");
});
test("P231 rejects modified backup bytes before invoking restore",async t=>{
 const tools=await fakePostgresTools(t),dir=join(tools,"backups");
 const backup=await createEncryptedBackup({databaseUrl:"postgres://app:pw@127.0.0.1:5432/supermarket_ci",backupDir:dir,backupName:"tamper.smbak",encryptionKey:KEY,approved:"true"});
 const {open}=await import("node:fs/promises");const handle=await open(backup.file,"r+");try{await handle.write(Buffer.from([0]),0,1,20);}finally{await handle.close();}
 await assert.rejects(restoreEncryptedBackup({databaseUrl:"postgres://app:pw@127.0.0.1:5432/supermarket_restore_ci",backupDir:dir,backupFile:backup.file,encryptionKey:KEY,approved:"true"}),/CHECKSUM_MISMATCH/);
});

import test from "node:test";
import assert from "node:assert/strict";
import {deriveBackupKey,parseDatabaseUrl,validateRestoreTarget} from "./postgres-backup.mjs";
test("P228 parses PostgreSQL connection details without exposing credentials",()=>{
 const db=parseDatabaseUrl("postgres://app:secret%40pass@127.0.0.1:5432/supermarket_test");
 assert.deepEqual({host:db.host,port:db.port,database:db.database,user:db.user},{host:"127.0.0.1",port:"5432",database:"supermarket_test",user:"app"});
 assert.equal(db.password,"secret@pass");
});
test("P228 requires a 32-byte encryption key",()=>{
 assert.throws(()=>deriveBackupKey("short"),/32_BYTES/);
 assert.equal(deriveBackupKey("a".repeat(64)).length,32);
});
test("P228 refuses restore to production or non-loopback databases",()=>{
 assert.throws(()=>validateRestoreTarget("postgres://u:p@db.example.com:5432/supermarket_restore"),/LOOPBACK_DISPOSABLE/);
 assert.throws(()=>validateRestoreTarget("postgres://u:p@127.0.0.1:5432/supermarket"),/LOOPBACK_DISPOSABLE/);
 assert.equal(validateRestoreTarget("postgres://u:p@127.0.0.1:5432/supermarket_restore_test").database,"supermarket_restore_test");
});

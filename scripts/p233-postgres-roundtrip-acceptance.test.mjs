import test from "node:test";
import assert from "node:assert/strict";
import {runPostgresRoundTrip} from "./p233-postgres-roundtrip-acceptance.mjs";
test("P233 verifies a unique sentinel survives encrypted PostgreSQL backup and restore",async()=>{
 const calls=[];
 const result=await runPostgresRoundTrip({sourceUrl:"postgres://app:pw@127.0.0.1:5432/source_ci",targetUrl:"postgres://app:pw@127.0.0.1:5432/target_restore_ci",backupDir:"/tmp/p233-test",encryptionKey:"a".repeat(64),backupApproved:"true",restoreApproved:"true",executePsql:async(db,sql)=>{calls.push({database:db.database,sql});return sql.startsWith("SELECT")?"verified-test":"";},backup:async()=>({file:"/tmp/p233-test/p233-test.smbak",sha256:"a".repeat(64)}),restore:async()=>({restored:true})});
 assert.equal(result.passed,true);assert.equal(result.sentinelVerified,true);assert.ok(calls.some(c=>c.sql.startsWith("CREATE TABLE")));assert.ok(calls.some(c=>c.database==="target_restore_ci"&&c.sql.startsWith("SELECT")));
});
test("P233 refuses to run without explicit approvals",async()=>{await assert.rejects(runPostgresRoundTrip({sourceUrl:"postgres://app:pw@127.0.0.1:5432/source_ci",targetUrl:"postgres://app:pw@127.0.0.1:5432/target_restore_ci"}),/EXPLICIT_BACKUP_AND_RESTORE_APPROVAL/);});
test("P233 rejects same source and restore database",async()=>{await assert.rejects(runPostgresRoundTrip({sourceUrl:"postgres://app:pw@127.0.0.1:5432/same_ci",targetUrl:"postgres://app:pw@127.0.0.1:5432/same_restore",backupApproved:"true",restoreApproved:"true"}),/SOURCE_AND_RESTORE_DATABASE_MUST_DIFFER/);});

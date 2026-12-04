import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const root=process.cwd();
const migrationDir=path.join(root,"database","migrations");
const rollbackDir=path.join(migrationDir,"rollback");
test("P381 keeps every operator-managed rollback SQL file outside automatic migrations",()=>{
 const rootFiles=fs.readdirSync(migrationDir).filter(name=>name.endsWith(".rollback.sql"));
 assert.deepEqual(rootFiles,[]);
 const expected=[
  "202612040001-delivery-native-external-carrier-handoff.rollback.sql",
  "202612040002-supplier-tds-nil-certificate-base.rollback.sql",
  "202612040003-marketplace-delivery-fee-aggregation.rollback.sql",
  "202612040004-marketplace-delivery-route-optimization.rollback.sql"
 ];
 for(const name of expected)assert.ok(fs.existsSync(path.join(rollbackDir,name)),name+" must be in rollback/");
});

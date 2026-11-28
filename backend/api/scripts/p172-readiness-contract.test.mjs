import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { compareMigrationLedger, classifyPrerequisites } from "./p172-readiness-contract.mjs";

const migrations = [
  { name: "001-a.sql", source: "BEGIN; SELECT 1; COMMIT;" },
  { name: "002-b.sql", source: "BEGIN; SELECT 2; COMMIT;" }
];
const ledger = migrations.map(({ name, source }) => ({ name, checksum: createHash("sha256").update(source.trim()).digest("hex") }));

test("exact migration ledger is accepted", () => assert.equal(compareMigrationLedger(migrations, ledger).exact, true));
test("missing migration is reported", () => assert.deepEqual(compareMigrationLedger(migrations, ledger.slice(0,1)).missing, ["002-b.sql"]));
test("unknown migration is reported", () => assert.deepEqual(compareMigrationLedger(migrations, [...ledger,{name:"999-extra.sql",checksum:"f".repeat(64)}]).unknown, ["999-extra.sql"]));
test("checksum drift is reported", () => assert.deepEqual(compareMigrationLedger(migrations, [{...ledger[0],checksum:"f".repeat(64)},ledger[1]]).changed, ["001-a.sql"]));
test("prerequisite readiness is all pass when dependencies exist", () => assert.ok(classifyPrerequisites({nodeMajor:22,pnpm:true,psql:true,databaseUrl:true,apiOrigin:true,apiHealth:true}).every(x=>x.status==="PASS")));
test("missing infrastructure is reported blocked", () => assert.equal(classifyPrerequisites({nodeMajor:22,pnpm:false,psql:false,databaseUrl:false,apiOrigin:false,apiHealth:false}).filter(x=>x.status==="BLOCKED").length,5));

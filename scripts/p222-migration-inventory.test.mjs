import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildMigrationInventory } from "./p222-migration-inventory.mjs";

function fixture(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "p222-migrations-"));
  const migrations = path.join(root, "database", "migrations");
  fs.mkdirSync(path.join(migrations, "rollback"), { recursive: true });
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(migrations, name), body);
  return root;
}

test("P222 inventories ordered transaction-wrapped migrations and checksums", () => {
  const root = fixture({
    "000000000002-second.sql": "BEGIN; SELECT 2; COMMIT;",
    "000000000001-first.sql": "BEGIN; SELECT 1; COMMIT;"
  });
  const report = buildMigrationInventory(root);
  assert.equal(report.migrationCount, 2);
  assert.equal(report.migrations[0].name, "000000000001-first.sql");
  assert.match(report.migrations[0].checksumSha256, /^[a-f0-9]{64}$/);
  assert.equal(report.invalidTransactionFiles.length, 0);
});

test("P222 detects migration files that are not transaction wrapped", () => {
  const root = fixture({ "000000000001-invalid.sql": "CREATE TABLE unsafe(id integer);" });
  const report = buildMigrationInventory(root);
  assert.deepEqual(report.invalidTransactionFiles, ["000000000001-invalid.sql"]);
});

test("P222 reports rollback coverage without falsely requiring irreversible migrations to have rollback scripts", () => {
  const root = fixture({ "000000000001-forward-only.sql": "BEGIN; SELECT 1; COMMIT;" });
  const report = buildMigrationInventory(root);
  assert.equal(report.rollbackMissingCount, 1);
  assert.equal(report.migrations[0].rollbackAvailable, false);
});

test("P222 detects duplicate migration sequence prefixes", () => {
  const root = fixture({
    "000000000001-first.sql": "BEGIN; SELECT 1; COMMIT;",
    "000000000001-second.sql": "BEGIN; SELECT 2; COMMIT;"
  });
  const report = buildMigrationInventory(root);
  assert.deepEqual(report.duplicatePrefixes, ["000000000001"]);
});

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { auditMigrationIntegrity } from "./p237-migration-integrity.mjs";

function fixture(files = {}, rollbacks = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "p237-migrations-"));
  const directory = path.join(root, "database", "migrations");
  fs.mkdirSync(path.join(directory, "rollback"), { recursive: true });
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(directory, name), body);
  for (const name of rollbacks) fs.writeFileSync(path.join(directory, "rollback", name), "-- reviewed rollback\n");
  return root;
}

test("P237 inventories ordered migrations with stable per-file and aggregate checksums", () => {
  const root = fixture({
    "000000000002-second.sql": "BEGIN; SELECT 2; COMMIT;",
    "000000000001-first.sql": "-- migration header\nBEGIN TRANSACTION; SELECT 1; COMMIT;\n"
  }, ["000000000001-first.rollback.sql"]);
  const first = auditMigrationIntegrity(root);
  const second = auditMigrationIntegrity(root);
  assert.equal(first.valid, true);
  assert.equal(first.migrationCount, 2);
  assert.equal(first.migrations[0].name, "000000000001-first.sql");
  assert.equal(first.rollbackCount, 1);
  assert.match(first.inventorySha256, /^[a-f0-9]{64}$/);
  assert.equal(first.inventorySha256, second.inventorySha256);
});

test("P237 rejects invalid filenames, duplicate sequence prefixes and unwrapped SQL", () => {
  const root = fixture({
    "000000000001-first.sql": "BEGIN; SELECT 1; COMMIT;",
    "000000000001-second.sql": "CREATE TABLE unsafe(id integer);",
    "legacy.sql": "BEGIN; SELECT 2; COMMIT;"
  });
  const report = auditMigrationIntegrity(root);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some(error => error.code === "MIGRATION_FILENAME_INVALID"));
  assert.ok(report.errors.some(error => error.code === "MIGRATION_SEQUENCE_DUPLICATE"));
  assert.ok(report.errors.some(error => error.code === "MIGRATION_TRANSACTION_BOUNDARY_INVALID"));
});

test("P237 reports orphan rollback files without counting them as forward migrations", () => {
  const root = fixture({ "000000000001-first.sql": "BEGIN; SELECT 1; COMMIT;" }, ["000000000009-orphan.rollback.sql"]);
  const report = auditMigrationIntegrity(root);
  assert.equal(report.migrationCount, 1);
  assert.deepEqual(report.orphanRollbacks, ["000000000009-orphan.rollback.sql"]);
  assert.ok(report.errors.some(error => error.code === "ROLLBACK_WITHOUT_FORWARD_MIGRATION"));
});

test("P237 rejects empty migrations and reports missing migration directory", () => {
  const root = fixture({ "000000000001-empty.sql": "  " });
  const report = auditMigrationIntegrity(root);
  assert.ok(report.errors.some(error => error.code === "MIGRATION_EMPTY"));
  const missing = fs.mkdtempSync(path.join(os.tmpdir(), "p237-empty-"));
  assert.equal(auditMigrationIntegrity(missing).errors[0].code, "MIGRATION_DIRECTORY_MISSING");
});

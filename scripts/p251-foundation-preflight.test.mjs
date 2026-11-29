import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { auditFoundation } from "./p251-foundation-preflight.mjs";

function fixture({ lockfile = true, migration = "BEGIN; SELECT 1; COMMIT;\n", manager = "pnpm@10.0.0" } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "p251-foundation-"));
  fs.mkdirSync(path.join(root, "database", "migrations", "rollback"), { recursive: true });
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "root", packageManager: manager }));
  fs.writeFileSync(path.join(root, "pnpm-workspace.yaml"), "packages:\n  - 'apps/*'\n  - 'backend/*'\n  - 'packages/*'\n");
  fs.mkdirSync(path.join(root, "apps", "web"), { recursive: true });
  fs.writeFileSync(path.join(root, "apps", "web", "package.json"), JSON.stringify({ name: "@fixture/web" }));
  fs.writeFileSync(path.join(root, "database", "migrations", "000000000001-fixture.sql"), migration);
  if (lockfile) fs.writeFileSync(path.join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\nimporters:\n  .: {}\n  apps/web: {}\n");
  return root;
}

test("P251 accepts a complete pinned workspace, lockfile importers and ordered migrations", () => {
  const report = auditFoundation(fixture(), "22.11.0");
  assert.equal(report.valid, true);
  assert.equal(report.status, "READY");
  assert.equal(report.workspacePackageCount, 1);
  assert.equal(report.lockfile.version, "9.0");
  assert.equal(report.migration.valid, true);
  assert.match(report.lockfile.sha256, /^[a-f0-9]{64}$/);
});

test("P251 fails closed when the committed lockfile is missing", () => {
  const report = auditFoundation(fixture({ lockfile: false }), "22.11.0");
  assert.equal(report.valid, false);
  assert.ok(report.errors.some(item => item.code === "LOCKFILE_MISSING"));
});

test("P251 rejects wrong package manager and incomplete workspace importer coverage", () => {
  const root = fixture({ manager: "pnpm@9.15.0" });
  fs.writeFileSync(path.join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\nimporters:\n  .: {}\n");
  const report = auditFoundation(root, "22.11.0");
  assert.ok(report.errors.some(item => item.code === "PNPM_VERSION_NOT_PINNED"));
  assert.ok(report.errors.some(item => item.code === "LOCKFILE_IMPORTER_MISSING" && item.importer === "apps/web"));
});

test("P251 rejects missing workspace manifests and invalid migration inventory", () => {
  const root = fixture({ migration: "CREATE TABLE unsafe(id integer);\n" });
  fs.unlinkSync(path.join(root, "apps", "web", "package.json"));
  const report = auditFoundation(root, "22.11.0");
  assert.ok(report.errors.some(item => item.code === "WORKSPACE_PACKAGE_MANIFEST_MISSING"));
  assert.ok(report.errors.some(item => item.code === "MIGRATION_INTEGRITY_FAILURE"));
});

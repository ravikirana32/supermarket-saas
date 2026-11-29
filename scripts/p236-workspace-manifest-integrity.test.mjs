import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { auditWorkspace } from "./p236-workspace-manifest-integrity.mjs";

function fixture(rootManifest, extra = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "p236-manifests-"));
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify(rootManifest));
  for (const [file, value] of Object.entries(extra)) {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify(value));
  }
  return root;
}

test("P236 validates pinned pnpm and produces a stable manifest digest", () => {
  const root = fixture({ name: "root", packageManager: "pnpm@10.0.0" }, {
    "apps/store/package.json": { name: "@shop/store", dependencies: { react: "^19.0.0" } }
  });
  const first = auditWorkspace(root);
  const second = auditWorkspace(root);
  assert.equal(first.valid, true);
  assert.equal(first.manifestSha256, second.manifestSha256);
  assert.equal(first.manifestCount, 2);
  assert.equal(first.lockfile.status, "MISSING");
});

test("P236 rejects missing package-manager pin and floating or URL dependencies", () => {
  const root = fixture({ name: "root" }, {
    "apps/store/package.json": { name: "@shop/store", dependencies: { react: "latest", unsafe: "https://example.test/pkg.tgz" } }
  });
  const report = auditWorkspace(root);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some(error => error.code === "PACKAGE_MANAGER_NOT_PINNED"));
  assert.equal(report.errors.filter(error => error.code === "DEPENDENCY_SPECIFIER_UNPINNED_OR_UNSUPPORTED").length, 2);
});

test("P236 detects duplicate workspace package names and unresolved workspace links", () => {
  const root = fixture({ name: "root", packageManager: "pnpm@10.0.0" }, {
    "apps/a/package.json": { name: "@shop/shared" },
    "apps/b/package.json": { name: "@shop/shared", dependencies: { "@shop/missing": "workspace:*" } }
  });
  const report = auditWorkspace(root);
  assert.ok(report.errors.some(error => error.code === "PACKAGE_NAME_DUPLICATE"));
  assert.ok(report.errors.some(error => error.code === "WORKSPACE_DEPENDENCY_NOT_FOUND"));
});

test("P236 ignores generated folders and fingerprints a present lockfile", () => {
  const root = fixture({ name: "root", packageManager: "pnpm@10.0.0" });
  fs.mkdirSync(path.join(root, "node_modules", "fake"), { recursive: true });
  fs.writeFileSync(path.join(root, "node_modules", "fake", "package.json"), "{}");
  fs.writeFileSync(path.join(root, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
  const report = auditWorkspace(root);
  assert.equal(report.manifestCount, 1);
  assert.equal(report.lockfile.status, "PRESENT");
  assert.match(report.lockfile.sha256, /^[a-f0-9]{64}$/);
});

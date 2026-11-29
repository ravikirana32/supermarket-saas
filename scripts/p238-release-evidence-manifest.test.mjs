import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createEvidenceManifest, verifyEvidenceManifest } from "./p238-release-evidence-manifest.mjs";

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "p238-evidence-"));
  fs.mkdirSync(path.join(root, "scripts"), { recursive: true });
  fs.writeFileSync(path.join(root, "scripts", "check.mjs"), "export const ok = true;\n");
  fs.writeFileSync(path.join(root, "workflow.yml"), "name: CI\n");
  return root;
}

test("P238 creates and verifies a sorted SHA-256 evidence manifest", () => {
  const root = fixture();
  const manifest = createEvidenceManifest({
    root,
    files: ["workflow.yml", "scripts/check.mjs"],
    sourceCommit: "a".repeat(40),
    workflow: { name: "quality", runId: 123, runAttempt: 1, ref: "refs/heads/main" }
  });
  assert.equal(manifest.artifacts[0].path, "scripts/check.mjs");
  assert.match(manifest.manifestSha256, /^[a-f0-9]{64}$/);
  assert.equal(verifyEvidenceManifest(manifest, root).valid, true);
});

test("P238 detects tampered source evidence and manifest digest changes", () => {
  const root = fixture();
  const manifest = createEvidenceManifest({ root, files: ["workflow.yml"] });
  fs.writeFileSync(path.join(root, "workflow.yml"), "name: altered\n");
  const report = verifyEvidenceManifest(manifest, root);
  assert.equal(report.valid, false);
  assert.ok(report.errors.some(error => error.startsWith("EVIDENCE_CHECKSUM_MISMATCH")));
});

test("P238 rejects path traversal, absolute paths and duplicate evidence files", () => {
  const root = fixture();
  assert.throws(() => createEvidenceManifest({ root, files: ["../outside.txt"] }), /EVIDENCE_PATH_TRAVERSAL/);
  assert.throws(() => createEvidenceManifest({ root, files: [path.join(root, "workflow.yml")] }), /EVIDENCE_PATH_INVALID/);
  assert.throws(() => createEvidenceManifest({ root, files: ["workflow.yml", "workflow.yml"] }), /EVIDENCE_FILE_DUPLICATE/);
});

test("P238 rejects invalid commit provenance and symlink evidence", () => {
  const root = fixture();
  assert.throws(() => createEvidenceManifest({ root, files: ["workflow.yml"], sourceCommit: "not-a-sha" }), /SOURCE_COMMIT_INVALID/);
  fs.symlinkSync(path.join(root, "workflow.yml"), path.join(root, "scripts", "linked.yml"));
  assert.throws(() => createEvidenceManifest({ root, files: ["scripts/linked.yml"] }), /EVIDENCE_NOT_REGULAR_FILE/);
});

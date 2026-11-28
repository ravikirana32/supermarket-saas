#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const lockPath = path.join(root, "pnpm-lock.yaml");
const approvalPath = path.join(root, "artifacts/p180-lockfile-approval-evidence.json");
const approvalValidator = path.join(root, "scripts/p180-lockfile-approval-evidence.mjs");
const evidencePath = path.join(root, "artifacts/p181-frozen-install-evidence.json");
const hash = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

if (process.env.P181_FROZEN_INSTALL !== "1") {
  console.log("BLOCKED: set P181_FROZEN_INSTALL=1 only after owner approval and environment readiness.");
  process.exit(2);
}
if (!fs.existsSync(lockPath)) throw new Error("pnpm-lock.yaml is absent; frozen installation refused.");
if (!fs.existsSync(approvalPath)) throw new Error("P180 owner approval evidence is absent; frozen installation refused.");

const validation = spawnSync(process.execPath, [approvalValidator], { cwd: root, encoding: "utf8" });
if (validation.error || validation.status !== 0) {
  console.error(validation.stdout ?? "");
  console.error(validation.stderr ?? "");
  throw new Error("P180 lockfile approval validation failed; frozen installation refused.");
}
const dependencyReview = spawnSync(process.execPath, [path.join(root, "scripts/p182-validate-dependency-review.mjs")], { cwd: root, encoding: "utf8" });
if (dependencyReview.error || dependencyReview.status !== 0) {
  console.error(dependencyReview.stdout ?? "");
  console.error(dependencyReview.stderr ?? "");
  throw new Error("P182 dependency review is not approved; frozen installation refused.");
}
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
if (pkg.packageManager !== "pnpm@10.0.0") throw new Error("Root package manager pin drifted.");
const lockHash = hash(lockPath);
const approval = JSON.parse(fs.readFileSync(approvalPath, "utf8"));
if (approval.lockfileSha256 !== lockHash) throw new Error("Approval evidence is not bound to current lockfile.");

const command = process.platform === "win32" ? "corepack.cmd" : "corepack";
const args = ["pnpm@10.0.0", "install", "--frozen-lockfile", "--ignore-scripts", "--reporter=append-only"];
const result = spawnSync(command, args, {
  cwd: root, encoding: "utf8", stdio: "inherit",
  env: { ...process.env, npm_config_ignore_scripts: "true" },
  timeout: 30 * 60 * 1000, maxBuffer: 16 * 1024 * 1024
});
const record = {
  phase: "P181",
  operation: "frozen-install",
  completedAt: new Date().toISOString(),
  packageManager: "pnpm@10.0.0",
  lockfileSha256: lockHash,
  approvalEvidenceSha256: hash(approvalPath),
  command: "corepack pnpm@10.0.0 install --frozen-lockfile --ignore-scripts",
  lifecycleScripts: "DISABLED",
  exitCode: result.status ?? null,
  outcome: result.status === 0 ? "PASS" : "FAIL",
  error: result.error?.message ?? null
};
fs.mkdirSync(path.dirname(evidencePath), { recursive: true });
fs.writeFileSync(evidencePath, JSON.stringify(record, null, 2) + "\n");
if (result.error || result.status !== 0) process.exit(1);
console.log("Frozen dependency installation completed with lifecycle scripts disabled.");

#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const installPath = path.join(root, "artifacts/p181-frozen-install-evidence.json");
const lockPath = path.join(root, "pnpm-lock.yaml");
const approvalPath = path.join(root, "artifacts/p180-lockfile-approval-evidence.json");
const hash = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
if (process.env.P181_BUILD_EXECUTION !== "1") {
  console.log("BLOCKED: set P181_BUILD_EXECUTION=1 only after a successful P181 frozen install.");
  process.exit(2);
}
for (const p of [installPath, lockPath, approvalPath]) if (!fs.existsSync(p)) throw new Error(`Required evidence/input missing: ${path.basename(p)}`);
const install = JSON.parse(fs.readFileSync(installPath, "utf8"));
if (install.outcome !== "PASS" || install.exitCode !== 0) throw new Error("A successful frozen install is required before builds.");
if (install.lockfileSha256 !== hash(lockPath)) throw new Error("Lockfile changed after frozen install.");
if (install.approvalEvidenceSha256 !== hash(approvalPath)) throw new Error("Approval evidence changed after frozen install.");
const result = spawnSync(process.execPath, [path.join(root, "scripts/p179-run-workspace-builds.mjs")], {
  cwd: root, encoding: "utf8", stdio: "inherit",
  env: { ...process.env, P179_BUILD_EXECUTION: "1" },
  timeout: 60 * 60 * 1000, maxBuffer: 16 * 1024 * 1024
});
const p179Results = path.join(root, "artifacts/p179-workspace-build-results.json");
const record = {
  phase: "P181",
  completedAt: new Date().toISOString(),
  lockfileSha256: hash(lockPath),
  installEvidenceSha256: hash(installPath),
  buildRunnerExitCode: result.status ?? null,
  outcome: result.status === 0 ? "PASS" : "FAIL",
  error: result.error?.message ?? null,
  workspaceResultsPresent: fs.existsSync(p179Results)
};
fs.writeFileSync(path.join(root, "artifacts/p181-workspace-build-evidence.json"), JSON.stringify(record, null, 2) + "\n");
if (result.error || result.status !== 0) process.exit(1);

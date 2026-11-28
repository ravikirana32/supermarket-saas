#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const checks = [
  ["frozen install runner exists", fs.existsSync(path.join(root, "scripts/p181-frozen-install.mjs"))],
  ["workspace build runner exists", fs.existsSync(path.join(root, "scripts/p181-workspace-builds.mjs"))],
  ["P181 verifier exists", true],
  ["P180 approval validator retained", fs.existsSync(path.join(root, "scripts/p180-lockfile-approval-evidence.mjs"))],
  ["P179 build runner retained", fs.existsSync(path.join(root, "scripts/p179-run-workspace-builds.mjs"))],
  ["package manager pinned", pkg.packageManager === "pnpm@10.0.0"],
  ["install runner requires explicit opt-in", fs.readFileSync(path.join(root,"scripts/p181-frozen-install.mjs"),"utf8").includes('P181_FROZEN_INSTALL !== "1"')],
  ["install runner uses frozen lockfile", fs.readFileSync(path.join(root,"scripts/p181-frozen-install.mjs"),"utf8").includes('"--frozen-lockfile"')],
  ["install runner disables lifecycle scripts", fs.readFileSync(path.join(root,"scripts/p181-frozen-install.mjs"),"utf8").includes('"--ignore-scripts"')],
  ["install requires P180 approval validator", fs.readFileSync(path.join(root,"scripts/p181-frozen-install.mjs"),"utf8").includes("approvalValidator")],
  ["build runner requires explicit opt-in", fs.readFileSync(path.join(root,"scripts/p181-workspace-builds.mjs"),"utf8").includes('P181_BUILD_EXECUTION !== "1"')],
  ["build runner verifies lockfile hash after install", fs.readFileSync(path.join(root,"scripts/p181-workspace-builds.mjs"),"utf8").includes("install.lockfileSha256 !== hash(lockPath)")],
  ["build runner verifies approval evidence hash", fs.readFileSync(path.join(root,"scripts/p181-workspace-builds.mjs"),"utf8").includes("install.approvalEvidenceSha256 !== hash(approvalPath)")],
  ["no lockfile fabricated", !fs.existsSync(path.join(root,"pnpm-lock.yaml"))],
  ["P180 approval evidence not fabricated", !fs.existsSync(path.join(root,"artifacts/p180-lockfile-approval-evidence.json"))],
  ["P181 runbook exists", fs.existsSync(path.join(root,"docs/runbooks/gr7-p181-install-build.md"))],
  ["P181 phase detail exists", fs.existsSync(path.join(root,"docs/phase-details/P181-GR7-FROZEN-INSTALL-AND-BUILD-REMEDIATION.md"))],
  ["P181 reports exist", ["P181-DELIVERY-REPORT.md","P181-IMPLEMENTATION-CHECKLIST.md","P181-VERIFICATION-REPORT.md"].every(x=>fs.existsSync(path.join(root,x)))],
  ["master roadmap retained", fs.existsSync(path.join(root,"docs/roadmap/MASTER-ROADMAP.md"))],
  ["phase tracker retained", fs.existsSync(path.join(root,"docs/roadmap/PHASE-TRACKER.md"))],
  ["gap register retained", fs.existsSync(path.join(root,"docs/open-gaps/MASTER-OPEN-GAPS-REGISTER.md"))]
];
let failed=0;
for (const [label,ok] of checks) { console.log(`${ok?"PASS":"FAIL"} ${label}`); if(!ok) failed++; }
console.log(`P181 source verification: ${checks.length-failed}/${checks.length} PASS`);
process.exit(failed?1:0);

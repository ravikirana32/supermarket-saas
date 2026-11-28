import { spawnSync } from "node:child_process";
import { readFile, access, writeFile, mkdir } from "node:fs/promises";
import { constants } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
if (process.env.P179_BUILD_EXECUTION !== "1") {
  console.log("BLOCKED: set P179_BUILD_EXECUTION=1 only after reviewed frozen installation is complete.");
  process.exit(2);
}
const lock = resolve(root, "pnpm-lock.yaml");
try { await access(lock, constants.F_OK); }
catch { throw new Error("pnpm-lock.yaml is absent; build execution refused."); }
const readiness = spawnSync(process.execPath, [resolve(root, "scripts/p179-workspace-build-readiness.mjs")], { cwd: root, encoding: "utf8" });
if (readiness.error || readiness.status !== 0) throw new Error("Workspace build readiness audit failed.");
const summary = JSON.parse(readiness.stdout.split("\nPASS:")[0]);
const targets = [
  { name: "@supermarket/api", commands: ["typecheck", "build"] },
  { name: "@supermarket/superadmin", commands: ["typecheck", "build"] },
  { name: "@supermarket/storefront", commands: ["build"] },
  { name: "@supermarket/pos-desktop", commands: ["build"] },
  { name: "@supermarket/customer-mobile", commands: ["typecheck"] }
];
const results = [];
for (const target of targets) {
  for (const command of target.commands) {
    const result = spawnSync("corepack", ["pnpm@10.0.0", "--filter", target.name, "run", command], {
      cwd: root, encoding: "utf8", timeout: 10 * 60 * 1000,
      env: process.env, maxBuffer: 8 * 1024 * 1024
    });
    results.push({
      package: target.name, command,
      exitCode: result.status ?? null,
      outcome: result.status === 0 ? "PASS" : "FAIL",
      error: result.error?.message ?? null,
      stdoutTail: (result.stdout ?? "").slice(-3000),
      stderrTail: (result.stderr ?? "").slice(-3000)
    });
    if (result.error || result.status !== 0) break;
  }
}
await mkdir(resolve(root, "artifacts"), { recursive: true });
await writeFile(resolve(root, "artifacts/p179-workspace-build-results.json"), JSON.stringify({
  phase: "P179", generatedAt: new Date().toISOString(),
  execution: "OWNER_OPT_IN", results,
  passed: results.filter(x => x.outcome === "PASS").length,
  failed: results.filter(x => x.outcome === "FAIL").length
}, null, 2) + "\n");
if (results.some(x => x.outcome !== "PASS")) process.exit(1);
console.log("All configured P179 workspace typecheck/build commands passed. Mobile target uses typecheck only; tenant build is not a production app bundle.");

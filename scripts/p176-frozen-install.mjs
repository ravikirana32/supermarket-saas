import { spawnSync } from "node:child_process";
import { readFile, access } from "node:fs/promises";
import { constants } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const approved = process.env.P176_REGISTRY_APPROVED === "1";
const registry = process.env.P176_APPROVED_REGISTRY || "";
if (!approved) {
  console.log("BLOCKED: set P176_REGISTRY_APPROVED=1 only after the owner approves registry/network access.");
  process.exit(2);
}
if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?\/?$/.test(registry) || /@/.test(registry)) {
  throw new Error("P176_APPROVED_REGISTRY must be a credential-free HTTPS registry origin.");
}
const pkg = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
if (pkg.packageManager !== "pnpm@10.0.0") throw new Error("Expected pinned pnpm@10.0.0.");
try { await access(resolve(root, "pnpm-lock.yaml"), constants.F_OK); }
catch { throw new Error("pnpm-lock.yaml is missing; run the separately approved P175 generator first."); }
const audit = spawnSync(process.execPath, [resolve(root, "scripts/p176-lockfile-audit.mjs"), "--registry", registry], {
  cwd: root, encoding: "utf8", stdio: "inherit"
});
if (audit.error || audit.status !== 0) throw new Error("Lockfile audit did not pass; frozen install refused.");
const version = spawnSync("corepack", ["pnpm@10.0.0", "--version"], { cwd: root, encoding: "utf8" });
if (version.error || version.status !== 0 || version.stdout.trim() !== "10.0.0") {
  throw new Error("Pinned Corepack pnpm 10.0.0 is unavailable; frozen install refused.");
}
const result = spawnSync("corepack", ["pnpm@10.0.0", "install", "--frozen-lockfile", "--ignore-scripts", "--registry", registry], {
  cwd: root, encoding: "utf8", stdio: "inherit", timeout: 15 * 60 * 1000,
  env: { ...process.env, npm_config_registry: registry }
});
if (result.error) throw new Error(`Frozen install could not start: ${result.error.message}`);
if (result.status !== 0) throw new Error(`Frozen install failed with exit ${result.status}.`);
console.log("PASS: frozen dependency installation completed with lifecycle scripts disabled. Review native build requirements separately.");

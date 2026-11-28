import { spawnSync } from "node:child_process";
import { readFile, access, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const enabled = process.env.P178_LOCKFILE_GENERATION === "1";
const approved = process.env.P178_REGISTRY_APPROVED === "1";
const registry = process.env.P178_APPROVED_REGISTRY || "";
const registryPattern = /^https:\/\/[a-z0-9.-]+(?::\d+)?\/?$/;
if (!enabled || !approved) {
  console.log("BLOCKED: lockfile generation requires P178_LOCKFILE_GENERATION=1 and P178_REGISTRY_APPROVED=1 after owner approval.");
  process.exit(2);
}
if (!registryPattern.test(registry) || /@/.test(registry)) {
  throw new Error("P178_APPROVED_REGISTRY must be a credential-free HTTPS registry origin.");
}
const pkg = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
if (pkg.packageManager !== "pnpm@10.0.0") throw new Error("Expected root packageManager pnpm@10.0.0.");
const lockPath = resolve(root, "pnpm-lock.yaml");
try { await access(lockPath, constants.F_OK); throw new Error("pnpm-lock.yaml already exists; refusing to overwrite."); }
catch (error) { if (error.message.includes("already exists")) throw error; }

const dependencyReview = spawnSync(process.execPath, [resolve(root, "scripts/p182-validate-dependency-review.mjs")], {
  cwd: root, encoding: "utf8"
});
if (dependencyReview.error || dependencyReview.status !== 0) {
  console.error(dependencyReview.stdout ?? "");
  console.error(dependencyReview.stderr ?? "");
  throw new Error("P182 dependency decisions are not approved; lockfile generation refused.");
}

const manifestAudit = spawnSync(process.execPath, [resolve(root, "scripts/p177-workspace-graph-audit.mjs")], {
  cwd: root, encoding: "utf8"
});
if (manifestAudit.error || manifestAudit.status !== 0) throw new Error("P177 workspace graph audit failed; lockfile generation refused.");
const policyAudit = spawnSync(process.execPath, [resolve(root, "scripts/p178-dependency-policy-audit.mjs")], {
  cwd: root, encoding: "utf8"
});
if (policyAudit.error || policyAudit.status !== 0) throw new Error("P178 dependency policy audit failed; lockfile generation refused.");

const version = spawnSync("corepack", ["pnpm@10.0.0", "--version"], { cwd: root, encoding: "utf8" });
if (version.error || version.status !== 0 || version.stdout.trim() !== "10.0.0") {
  throw new Error("Pinned Corepack pnpm 10.0.0 unavailable; generation refused.");
}
const result = spawnSync("corepack", ["pnpm@10.0.0", "install", "--lockfile-only", "--ignore-scripts", "--registry", registry], {
  cwd: root, encoding: "utf8", stdio: "inherit", timeout: 10 * 60 * 1000,
  env: { ...process.env, npm_config_registry: registry }
});
if (result.error) throw new Error(`Lockfile generation could not start: ${result.error.message}`);
if (result.status !== 0) throw new Error(`Lockfile generation failed with exit ${result.status}; inspect resolver output.`);
await access(lockPath, constants.F_OK);
const lock = await readFile(lockPath);
const audit = spawnSync(process.execPath, [resolve(root, "scripts/p176-lockfile-audit.mjs"), "--registry", registry], {
  cwd: root, encoding: "utf8", stdio: "inherit"
});
const evidence = {
  phase: "P178",
  generatedAt: new Date().toISOString(),
  registryOrigin: new URL(registry).origin,
  lockfileSha256: createHash("sha256").update(lock).digest("hex"),
  lockfileBytes: lock.length,
  postGenerationAuditExitCode: audit.status ?? null,
  reviewStatus: audit.status === 0 ? "REQUIRES_HUMAN_REVIEW" : "AUDIT_FAILED"
};
await writeFile(resolve(root, "artifacts/p178-lockfile-generation-evidence.json"), JSON.stringify(evidence, null, 2) + "\n");
if (audit.error || audit.status !== 0) throw new Error("Generated lockfile failed P176 audit. Preserve it for investigation; do not install.");
console.log("Lockfile generated and structural audit passed. Human package/version/peer/license/advisory review is mandatory before frozen install.");

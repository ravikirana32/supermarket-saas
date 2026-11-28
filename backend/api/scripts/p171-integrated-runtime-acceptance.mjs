import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { inspectApiOrigin, inspectDatabaseTarget } from "./p171-runtime-safety.mjs";

const root = resolve(new URL("../../../", import.meta.url).pathname);
const enabled = process.env.P171_RUNTIME_ACCEPTANCE === "1" &&
  process.env.P171_RUNTIME_TARGET === "disposable";

function requireValue(name) {
  if (!process.env[name]) throw new Error(`Missing required environment variable: ${name}`);
}
function safeEvidencePath(value) {
  const path = resolve(value || "artifacts/p171-runtime-evidence.json");
  if (!path.startsWith(root + "/")) throw new Error("P171 evidence file must be inside the repository");
  return path;
}
function run(label, command, args, env) {
  const result = spawnSync(command, args, { cwd: root, env, encoding: "utf8", timeout: 10 * 60 * 1000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error) throw new Error(`${label} could not start: ${result.error.message}`);
  const item = { label, status: result.status === 0 ? "PASS" : "FAIL", exitCode: result.status };
  evidence.checks.push(item);
  console.log(`${item.status} ${label}`);
  if (result.status !== 0) process.exitCode = result.status || 1;
  return result.status === 0;
}

const evidence = {
  phase: "P171",
  purpose: "Integrated disposable runtime acceptance",
  startedAt: new Date().toISOString(),
  target: "disposable",
  checks: [],
  secretsCaptured: false,
  productionActivationEnabled: false
};

if (!enabled) {
  console.log("SKIP P171 runtime acceptance: set P171_RUNTIME_ACCEPTANCE=1 and P171_RUNTIME_TARGET=disposable");
  console.log("No network requests, database writes or child processes were started.");
  process.exit(0);
}

for (const name of [
  "DATABASE_URL", "P171_API_ORIGIN",
  "P169_TOKEN_NO_PLATFORM_PERMISSION", "P169_TOKEN_PLATFORM_READ",
  "P169_TOKEN_NO_MFA", "P169_TOKEN_EXPIRED_MFA",
  "P169_TOKEN_RECENT_MFA_NO_PERMISSION"
]) requireValue(name);

const db = inspectDatabaseTarget(process.env.DATABASE_URL);
if (!db.ok) throw new Error(`P171 database target rejected: ${db.reason}`);
const api = inspectApiOrigin(process.env.P171_API_ORIGIN);
if (!api.ok) throw new Error(`P171 API target rejected: ${api.reason}`);
console.log(`P171 target accepted: disposable database name=${db.database}; API host=${api.host}`);

const pnpm = process.env.PNPM_BIN || "pnpm";
const evidencePath = safeEvidencePath(process.env.P171_EVIDENCE_FILE);
const childEnv = {
  ...process.env,
  P168_EVIDENCE_PROVIDER_PG_INTEGRATION: "1",
  P168_EVIDENCE_PROVIDER_PG_TARGET: "disposable",
  P169_API_ACCEPTANCE: "1",
  P169_API_TARGET: "disposable",
  P169_API_BASE_URL: api.origin
};

try {
  const healthResponse = await fetch(new URL("/health/live", api.origin), { signal: AbortSignal.timeout(8000) });
  evidence.checks.push({ label: "API liveness endpoint", status: healthResponse.status === 200 ? "PASS" : "FAIL", httpStatus: healthResponse.status });
  console.log(`${healthResponse.status === 200 ? "PASS" : "FAIL"} API liveness endpoint (HTTP ${healthResponse.status})`);
  if (healthResponse.status !== 200) process.exitCode = 1;
} catch {
  evidence.checks.push({ label: "API liveness endpoint", status: "FAIL", reason: "UNREACHABLE_OR_TIMEOUT" });
  console.log("FAIL API liveness endpoint (unreachable or timeout)");
  process.exitCode = 1;
}

if (process.exitCode !== 1) {
  run("PostgreSQL governance integration (P168)", pnpm, ["--dir", "backend/api", "test:p168-evidence-provider-postgres"], childEnv);
  run("Authentication and MFA unit suite (P169)", pnpm, ["--dir", "backend/api", "test:p169-authz-unit"], childEnv);
  run("Authenticated API HTTP acceptance (P169)", process.execPath, ["backend/api/scripts/p169-authenticated-api-acceptance.mjs"], childEnv);
}

evidence.finishedAt = new Date().toISOString();
evidence.result = evidence.checks.length && evidence.checks.every(item => item.status === "PASS") ? "PASS" : "FAIL";
await mkdir(dirname(evidencePath), { recursive: true });
await writeFile(evidencePath, JSON.stringify(evidence, null, 2) + "\n", { mode: 0o600 });
console.log(`P171 sanitized evidence written: ${evidencePath.slice(root.length + 1)}`);
console.log(`P171 integrated runtime acceptance: ${evidence.result} (${evidence.checks.filter(x => x.status === "PASS").length}/${evidence.checks.length})`);
if (evidence.result !== "PASS") process.exitCode = 1;

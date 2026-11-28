import { access, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { inspectApiOrigin, inspectDatabaseTarget } from "./p171-runtime-safety.mjs";
import { compareMigrationLedger, classifyPrerequisites } from "./p172-readiness-contract.mjs";

const root = resolve(fileURLToPath(new URL("../../../", import.meta.url)));
const enabled = process.env.P172_READINESS_AUDIT === "1" && process.env.P172_RUNTIME_TARGET === "disposable";
const evidencePath = resolve(process.env.P172_EVIDENCE_FILE || "artifacts/p172-readiness-evidence.json");
if (!evidencePath.startsWith(root + "/")) throw new Error("P172 evidence path must be inside repository");

const evidence = {
  phase: "P172",
  kind: "non-mutating-disposable-runtime-readiness",
  startedAt: new Date().toISOString(),
  target: "disposable",
  checks: [],
  secretsCaptured: false,
  databaseMutations: false,
  migrationsApplied: false,
  productionActivationEnabled: false
};
const add = (name, status, details = {}) => {
  evidence.checks.push({ name, status, ...details });
  console.log(`${status} ${name}${details.reason ? ` (${details.reason})` : ""}`);
};

if (!enabled) {
  console.log("SKIP P172 readiness audit: set P172_READINESS_AUDIT=1 and P172_RUNTIME_TARGET=disposable");
  console.log("No network request, database query or write was performed.");
  process.exit(0);
}

const nodeMajor = Number(process.versions.node.split(".")[0]);
const pnpmPath = spawnSync("pnpm", ["--version"], { encoding: "utf8" }).status === 0;
const psqlPath = spawnSync("psql", ["--version"], { encoding: "utf8" }).status === 0;
const dbTarget = inspectDatabaseTarget(process.env.DATABASE_URL);
const apiTarget = inspectApiOrigin(process.env.P171_API_ORIGIN);

add("Node.js version", nodeMajor >= 22 ? "PASS" : "BLOCKED", { major: nodeMajor });
add("pnpm package manager", pnpmPath ? "PASS" : "BLOCKED");
add("PostgreSQL client", psqlPath ? "PASS" : "BLOCKED");
add("Disposable PostgreSQL target", dbTarget.ok ? "PASS" : "BLOCKED", dbTarget.ok ? { databaseName: dbTarget.database } : { reason: dbTarget.reason });
add("Disposable API origin", apiTarget.ok ? "PASS" : "BLOCKED", apiTarget.ok ? { apiHost: apiTarget.host } : { reason: apiTarget.reason });

const migrationDir = resolve(root, "database/migrations");
const migrationNames = (await readdir(migrationDir)).filter(name => /^\d{12}-[a-z0-9-]+\.sql$/.test(name)).sort();
const migrationFiles = [];
let migrationSourceValid = true;
for (const name of migrationNames) {
  const source = await readFile(resolve(migrationDir, name), "utf8");
  if (!source.trim().startsWith("BEGIN;") || !source.trim().endsWith("COMMIT;")) migrationSourceValid = false;
  migrationFiles.push({ name, source });
}
add("Repository migration source integrity", migrationSourceValid && migrationFiles.length > 0 ? "PASS" : "FAIL", { migrationCount: migrationFiles.length });

const deps = await Promise.all([
  access(resolve(root, "node_modules"), constants.R_OK).then(() => true).catch(() => false),
  access(resolve(root, "backend/api/node_modules"), constants.R_OK).then(() => true).catch(() => false),
  access(resolve(root, "apps/superadmin/node_modules"), constants.R_OK).then(() => true).catch(() => false)
]);
add("Root dependencies installed", deps[0] ? "PASS" : "BLOCKED");
add("API dependencies installed", deps[1] ? "PASS" : "BLOCKED");
add("Superadmin dependencies installed", deps[2] ? "PASS" : "BLOCKED");

let apiHealthy = false;
if (apiTarget.ok) {
  try {
    const response = await fetch(new URL("/health/live", apiTarget.origin), { signal: AbortSignal.timeout(5000) });
    apiHealthy = response.status === 200;
    add("API liveness", apiHealthy ? "PASS" : "FAIL", { httpStatus: response.status });
  } catch {
    add("API liveness", "BLOCKED", { reason: "UNREACHABLE_OR_TIMEOUT" });
  }
} else {
  add("API liveness", "BLOCKED", { reason: "API_ORIGIN_NOT_ACCEPTED" });
}

let dbReady = false;
if (dbTarget.ok && psqlPath) {
  const url = new URL(process.env.DATABASE_URL);
  const env = {
    ...process.env,
    PGPASSWORD: decodeURIComponent(url.password),
    ...(url.searchParams.get("sslmode") ? { PGSSLMODE: url.searchParams.get("sslmode") } : {})
  };
  const args = [
    "--no-psqlrc", "--set", "ON_ERROR_STOP=1",
    "--host", url.hostname, "--port", url.port || "5432",
    "--username", decodeURIComponent(url.username),
    "--dbname", decodeURIComponent(url.pathname.replace(/^\//, "")),
    "--tuples-only", "--no-align", "--field-separator", "\t"
  ];
  const sql = [
    "SELECT current_setting('server_version');",
    "SELECT migration_name, checksum_sha256 FROM public.schema_migrations ORDER BY migration_name;",
    "SELECT to_regclass('public.evidence_provider_governance')::text, to_regclass('public.evidence_provider_approvals')::text, to_regclass('public.evidence_provider_governance_events')::text;"
  ].join("\n");
  const result = spawnSync("psql", args, { input: sql, encoding: "utf8", env, timeout: 15000, maxBuffer: 8 * 1024 * 1024 });
  if (result.status === 0) {
    const lines = result.stdout.trim().split(/\r?\n/);
    const serverVersion = lines[0] || "unknown";
    const ledgerRows = lines.slice(1, 1 + migrationNames.length).filter(Boolean).map(line => {
      const [name, checksum] = line.split("\t");
      return { name, checksum };
    });
    const tableRow = lines[1 + migrationNames.length] || "";
    const tables = tableRow.split("\t");
    const ledger = compareMigrationLedger(migrationFiles, ledgerRows);
    const requiredTables = tables.length === 3 && tables.every(value => value && value !== "");
    add("PostgreSQL connectivity", "PASS", { serverVersion });
    add("Exact migration ledger", ledger.exact ? "PASS" : "FAIL", {
      expected: ledger.expectedCount, applied: ledger.appliedCount,
      missingCount: ledger.missing.length, unknownCount: ledger.unknown.length, checksumMismatchCount: ledger.changed.length
    });
    add("Evidence governance tables", requiredTables ? "PASS" : "FAIL", { tableCount: tables.filter(Boolean).length });
    dbReady = ledger.exact && requiredTables;
  } else {
    add("PostgreSQL connectivity", "FAIL", { reason: "CONNECTION_OR_READ_QUERY_FAILED" });
  }
} else {
  add("PostgreSQL connectivity and ledger", "BLOCKED", { reason: !dbTarget.ok ? dbTarget.reason : "PSQL_NOT_INSTALLED" });
}

const prereqs = classifyPrerequisites({
  nodeMajor, pnpm: pnpmPath, psql: psqlPath,
  databaseUrl: dbTarget.ok, apiOrigin: apiTarget.ok, apiHealth: apiHealthy
});
evidence.prerequisites = prereqs;
evidence.finishedAt = new Date().toISOString();
evidence.result = evidence.checks.some(x => x.status === "FAIL") ? "FAIL"
  : evidence.checks.every(x => x.status === "PASS") ? "READY"
  : "BLOCKED";
await mkdir(dirname(evidencePath), { recursive: true });
await writeFile(evidencePath, JSON.stringify(evidence, null, 2) + "\n", { mode: 0o600 });
console.log(`P172 sanitized readiness evidence: ${evidencePath.slice(root.length + 1)}`);
console.log(`P172 readiness: ${evidence.result}`);
if (evidence.result !== "READY") process.exitCode = 2;

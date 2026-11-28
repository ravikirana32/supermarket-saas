import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { compareMigrationLedger, classifyPrerequisites } from "./p172-readiness-contract.mjs";

const runner = await readFile(new URL("./p172-disposable-runtime-readiness.mjs", import.meta.url), "utf8");
const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const rootPackage = JSON.parse(await readFile(new URL("../../../package.json", import.meta.url), "utf8"));
const checks = [];
const check = (name, condition) => { assert.ok(condition, name); checks.push(name); console.log(`PASS ${name}`); };

const files = [{ name: "001-a.sql", source: "BEGIN; SELECT 1; COMMIT;" }, { name: "002-b.sql", source: "BEGIN; SELECT 2; COMMIT;" }];
const exact = files.map(({ name, source }) => ({
  name, checksum: createHash("sha256").update(source.trim()).digest("hex")
}));
check("exact migration ledger passes", compareMigrationLedger(files, exact).exact);
check("missing migration is detected", compareMigrationLedger(files, exact.slice(0, 1)).missing.length === 1);
check("unknown migration is detected", compareMigrationLedger(files, [...exact, { name: "999-extra.sql", checksum: "f".repeat(64) }]).unknown.length === 1);
check("migration checksum drift is detected", compareMigrationLedger(files, [{ ...exact[0], checksum: "f".repeat(64) }, exact[1]]).changed.length === 1);
check("prerequisite classifier marks all available dependencies ready", classifyPrerequisites({ nodeMajor: 22, pnpm: true, psql: true, databaseUrl: true, apiOrigin: true, apiHealth: true }).every(x => x.status === "PASS"));
check("prerequisite classifier blocks missing DB/API tooling", classifyPrerequisites({ nodeMajor: 22, pnpm: false, psql: false, databaseUrl: false, apiOrigin: false, apiHealth: false }).filter(x => x.status === "BLOCKED").length === 5);
check("readiness runner requires explicit disposable opt-in", runner.includes('P172_READINESS_AUDIT === "1"') && runner.includes('P172_RUNTIME_TARGET === "disposable"'));
check("readiness runner only performs read queries and never applies migrations", runner.includes("SELECT current_setting") && !runner.includes("INSERT INTO") && !runner.includes("CREATE TABLE") && !runner.includes("scripts/db-migrate"));
check("readiness runner compares repository migration checksums", runner.includes("compareMigrationLedger") && runner.includes("checksum_sha256"));
check("readiness runner checks all three governance tables", ["evidence_provider_governance","evidence_provider_approvals","evidence_provider_governance_events"].every(x => runner.includes(x)));
check("readiness runner checks API liveness", runner.includes("/health/live"));
check("readiness evidence excludes secrets and uses owner-only file mode", runner.includes("secretsCaptured: false") && runner.includes("mode: 0o600"));
check("root and API package scripts registered", Boolean(packageJson.scripts["verify:p172-runtime-readiness"]) && Boolean(packageJson.scripts["test:p172-runtime-readiness"]) && Boolean(rootPackage.scripts["verify:p172-runtime-readiness"]));
console.log(`P172 readiness source verifier: ${checks.length}/${checks.length} PASS`);

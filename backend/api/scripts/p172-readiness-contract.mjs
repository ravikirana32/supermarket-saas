import { createHash } from "node:crypto";

export function compareMigrationLedger(migrationFiles, appliedRows) {
  const expected = new Map(migrationFiles.map(({ name, source }) => [
    name,
    createHash("sha256").update(source.trim()).digest("hex")
  ]));
  const applied = new Map(appliedRows.map(({ name, checksum }) => [name, checksum.trim()]));
  const missing = [...expected.keys()].filter(name => !applied.has(name));
  const unknown = [...applied.keys()].filter(name => !expected.has(name));
  const changed = [...expected].filter(([name, checksum]) => applied.has(name) && applied.get(name) !== checksum).map(([name]) => name);
  return {
    expectedCount: expected.size,
    appliedCount: applied.size,
    missing,
    unknown,
    changed,
    exact: missing.length === 0 && unknown.length === 0 && changed.length === 0 && expected.size === applied.size
  };
}

export function classifyPrerequisites({ nodeMajor, pnpm, psql, databaseUrl, apiOrigin, apiHealth }) {
  return [
    { name: "Node.js 22+", status: nodeMajor >= 22 ? "PASS" : "BLOCKED" },
    { name: "pnpm package manager", status: pnpm ? "PASS" : "BLOCKED" },
    { name: "PostgreSQL psql client", status: psql ? "PASS" : "BLOCKED" },
    { name: "disposable DATABASE_URL", status: databaseUrl ? "PASS" : "BLOCKED" },
    { name: "disposable API origin", status: apiOrigin ? "PASS" : "BLOCKED" },
    { name: "API liveness", status: apiHealth ? "PASS" : "BLOCKED" }
  ];
}

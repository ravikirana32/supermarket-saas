import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const MIGRATION_PATTERN = /^\\d{12}-[a-z0-9-]+\\.sql$/;

export function buildMigrationInventory(root = process.cwd()) {
  const directory = path.join(root, "database", "migrations");
  const rollbackDirectory = path.join(directory, "rollback");
  const names = fs.readdirSync(directory).filter(name => MIGRATION_PATTERN.test(name)).sort();
  const rollbackNames = new Set(fs.existsSync(rollbackDirectory) ? fs.readdirSync(rollbackDirectory) : []);
  const migrations = names.map((name, index) => {
    const source = fs.readFileSync(path.join(directory, name), "utf8").trim();
    const checksum = createHash("sha256").update(source).digest("hex");
    const wrapped = source.startsWith("BEGIN;") && source.endsWith("COMMIT;");
    const rollbackName = name.replace(/\\.sql$/, ".rollback.sql");
    return {
      sequence: index + 1,
      name,
      checksumSha256: checksum,
      transactionWrapped: wrapped,
      rollbackAvailable: rollbackNames.has(rollbackName),
      bytes: Buffer.byteLength(source)
    };
  });
  const prefixes = migrations.map(m => m.name.slice(0, 12));
  const duplicatePrefixes = [...new Set(prefixes.filter((value, index) => prefixes.indexOf(value) !== index))];
  const invalid = migrations.filter(m => !m.transactionWrapped).map(m => m.name);
  const temporaryFiles = fs.readdirSync(directory).filter(name => name.endsWith(".tmp") || name.endsWith(".bak"));
  return {
    phase: "P222",
    migrationCount: migrations.length,
    rollbackCount: migrations.filter(m => m.rollbackAvailable).length,
    rollbackMissingCount: migrations.filter(m => !m.rollbackAvailable).length,
    duplicatePrefixes,
    invalidTransactionFiles: invalid,
    temporaryFiles,
    migrations
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const report = buildMigrationInventory();
  console.log(JSON.stringify(report, null, 2));
  if (process.argv.includes("--strict") && (!report.migrationCount || report.duplicatePrefixes.length || report.invalidTransactionFiles.length)) {
    process.exitCode = 1;
  }
}

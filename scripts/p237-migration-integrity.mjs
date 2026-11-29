import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FORWARD_NAME = /^\d{12}-[a-z0-9-]+\.sql$/;
const ROLLBACK_NAME = /^\d{12}-[a-z0-9-]+\.rollback\.sql$/;

function stripLeadingComments(source) {
  let value = source.replace(/^\uFEFF/, "");
  while (true) {
    value = value.trimStart();
    if (value.startsWith("--")) {
      const end = value.indexOf("\n");
      value = end < 0 ? "" : value.slice(end + 1);
      continue;
    }
    if (value.startsWith("/*")) {
      const end = value.indexOf("*/", 2);
      if (end < 0) return value;
      value = value.slice(end + 2);
      continue;
    }
    return value;
  }
}

function stripTrailingComments(source) {
  let value = source.trimEnd();
  while (true) {
    if (value.endsWith("*/")) {
      const start = value.lastIndexOf("/*");
      if (start < 0) return value;
      value = value.slice(0, start).trimEnd();
      continue;
    }
    const lines = value.split("\n");
    const last = lines[lines.length - 1].trim();
    if (last.startsWith("--")) {
      lines.pop();
      value = lines.join("\n").trimEnd();
      continue;
    }
    return value;
  }
}

function isTransactionWrapped(source) {
  const leading = stripLeadingComments(source);
  const trailing = stripTrailingComments(leading);
  return /^BEGIN(?:\s+TRANSACTION)?\s*;/i.test(leading) &&
    /COMMIT\s*;$/i.test(trailing);
}

export function auditMigrationIntegrity(root = process.cwd()) {
  const directory = path.join(root, "database", "migrations");
  const rollbackDirectory = path.join(directory, "rollback");
  const errors = [];
  if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory()) {
    return { phase: "P237", migrationCount: 0, migrations: [], rollbackCount: 0, errors: [{ code: "MIGRATION_DIRECTORY_MISSING" }], valid: false };
  }
  const entries = fs.readdirSync(directory, { withFileTypes: true });
  const forwardEntries = entries.filter(entry => entry.name.endsWith(".sql") && entry.name !== "rollback");
  const invalidNames = forwardEntries.filter(entry => !FORWARD_NAME.test(entry.name)).map(entry => entry.name);
  for (const name of invalidNames) errors.push({ code: "MIGRATION_FILENAME_INVALID", name });
  const names = forwardEntries.filter(entry => FORWARD_NAME.test(entry.name)).map(entry => entry.name).sort();
  const duplicatePrefixes = [...new Set(names.map(name => name.slice(0, 12)).filter((prefix, index, all) => all.indexOf(prefix) !== index))];
  for (const prefix of duplicatePrefixes) errors.push({ code: "MIGRATION_SEQUENCE_DUPLICATE", prefix });
  const rollbackNames = fs.existsSync(rollbackDirectory)
    ? fs.readdirSync(rollbackDirectory, { withFileTypes: true }).filter(entry => entry.isFile()).map(entry => entry.name)
    : [];
  const rollbackSet = new Set(rollbackNames);
  const migrations = [];
  for (const name of names) {
    const fullPath = path.join(directory, name);
    const stat = fs.lstatSync(fullPath);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      errors.push({ code: "MIGRATION_NOT_REGULAR_FILE", name });
      continue;
    }
    const bytes = fs.readFileSync(fullPath);
    const source = bytes.toString("utf8");
    const checksumSha256 = createHash("sha256").update(bytes).digest("hex");
    const transactionWrapped = isTransactionWrapped(source);
    if (!source.trim()) errors.push({ code: "MIGRATION_EMPTY", name });
    if (!transactionWrapped) errors.push({ code: "MIGRATION_TRANSACTION_BOUNDARY_INVALID", name });
    const rollbackName = name.replace(/\.sql$/, ".rollback.sql");
    migrations.push({
      sequence: migrations.length + 1,
      name,
      bytes: bytes.length,
      checksumSha256,
      transactionWrapped,
      rollbackAvailable: rollbackSet.has(rollbackName)
    });
  }
  const forwardSet = new Set(names.map(name => name.replace(/\.sql$/, ".rollback.sql")));
  const orphanRollbacks = rollbackNames.filter(name => ROLLBACK_NAME.test(name) && !forwardSet.has(name)).sort();
  for (const name of orphanRollbacks) errors.push({ code: "ROLLBACK_WITHOUT_FORWARD_MIGRATION", name });
  const inventorySha256 = createHash("sha256")
    .update(migrations.map(item => item.name + "\0" + item.checksumSha256).join("\n"))
    .digest("hex");
  return {
    phase: "P237",
    migrationCount: migrations.length,
    rollbackCount: migrations.filter(item => item.rollbackAvailable).length,
    rollbackMissingCount: migrations.filter(item => !item.rollbackAvailable).length,
    invalidFilenameCount: invalidNames.length,
    duplicatePrefixes,
    orphanRollbacks,
    inventorySha256,
    migrations,
    errors,
    valid: errors.length === 0
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const report = auditMigrationIntegrity();
    const json = JSON.stringify(report, null, 2);
    console.log(json);
    const outputIndex = process.argv.indexOf("--output");
    if (outputIndex >= 0 && process.argv[outputIndex + 1]) {
      fs.mkdirSync(path.dirname(path.resolve(process.argv[outputIndex + 1])), { recursive: true });
      fs.writeFileSync(path.resolve(process.argv[outputIndex + 1]), json + "\n", { mode: 0o600 });
    }
    if (process.argv.includes("--strict") && !report.valid) process.exitCode = 1;
  } catch (error) {
    console.error("P237_MIGRATION_INTEGRITY_ERROR", error.message);
    process.exitCode = 1;
  }
}

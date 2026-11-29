import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { auditMigrationIntegrity } from "./p237-migration-integrity.mjs";

const REQUIRED_GLOBS = ["apps/*", "backend/*", "packages/*"];

function readJson(file, errors, code) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (error) { errors.push({ code, file: path.relative(process.cwd(), file), message: error.message }); return null; }
}

function workspaceDirectories(root, patterns) {
  const found = new Set();
  for (const pattern of patterns) {
    const [parent, wildcard] = pattern.split("/");
    if (wildcard !== "*") continue;
    const directory = path.join(root, parent);
    if (!fs.existsSync(directory)) continue;
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) found.add(path.join(parent, entry.name));
    }
  }
  return [...found].sort();
}

function parseWorkspacePatterns(source) {
  const patterns = [];
  let inPackages = false;
  for (const line of source.split(/\r?\n/)) {
    if (/^packages:\s*$/.test(line.trim())) { inPackages = true; continue; }
    if (inPackages && /^\S/.test(line)) break;
    if (inPackages) {
      const match = line.match(/^\s*-\s*['"]?([^'"\s]+)['"]?\s*$/);
      if (match) patterns.push(match[1]);
    }
  }
  return patterns;
}

function parseLockfileImporters(source) {
  const lines = source.split(/\r?\n/);
  const start = lines.findIndex(line => /^importers:\s*$/.test(line));
  if (start < 0) return [];
  const importers = [];
  for (let index = start + 1; index < lines.length; index++) {
    const line = lines[index];
    if (/^\S/.test(line) && line.trim()) break;
    const match = line.match(/^  (.+):\s*$/);
    if (match) importers.push(match[1].replace(/^['"]|['"]$/g, ""));
  }
  return importers;
}

export function auditFoundation(root = process.cwd(), nodeVersion = process.versions.node) {
  const errors = [];
  const warnings = [];
  const rootManifestPath = path.join(root, "package.json");
  const workspacePath = path.join(root, "pnpm-workspace.yaml");
  const rootManifest = readJson(rootManifestPath, errors, "ROOT_PACKAGE_JSON_INVALID");
  if (!rootManifest) errors.push({ code: "ROOT_PACKAGE_JSON_MISSING" });
  if (rootManifest?.packageManager !== "pnpm@10.0.0") {
    errors.push({ code: "PNPM_VERSION_NOT_PINNED", expected: "pnpm@10.0.0", actual: rootManifest?.packageManager ?? null });
  }
  const nodeMajor = Number(String(nodeVersion).split(".")[0]);
  if (!Number.isInteger(nodeMajor) || nodeMajor < 22) errors.push({ code: "NODE_VERSION_UNSUPPORTED", expected: ">=22", actual: nodeVersion });

  let patterns = [];
  if (!fs.existsSync(workspacePath)) errors.push({ code: "PNPM_WORKSPACE_MISSING" });
  else patterns = parseWorkspacePatterns(fs.readFileSync(workspacePath, "utf8"));
  for (const required of REQUIRED_GLOBS) {
    if (!patterns.includes(required)) errors.push({ code: "WORKSPACE_GLOB_MISSING", pattern: required });
  }

  const directories = workspaceDirectories(root, patterns);
  const manifests = [];
  for (const directory of directories) {
    const manifestPath = path.join(root, directory, "package.json");
    if (!fs.existsSync(manifestPath)) {
      errors.push({ code: "WORKSPACE_PACKAGE_MANIFEST_MISSING", directory });
      continue;
    }
    const manifest = readJson(manifestPath, errors, "WORKSPACE_PACKAGE_JSON_INVALID");
    if (manifest) manifests.push({ directory: directory.replaceAll(path.sep, "/"), name: manifest.name ?? null });
  }

  const lockPath = path.join(root, "pnpm-lock.yaml");
  let lockfile = { present: false, importers: [], sha256: null };
  if (!fs.existsSync(lockPath)) {
    errors.push({ code: "LOCKFILE_MISSING" });
  } else {
    const source = fs.readFileSync(lockPath, "utf8");
    const version = source.match(/^lockfileVersion:\s*['"]?([^'"\s]+)['"]?/m)?.[1] ?? null;
    const importers = parseLockfileImporters(source);
    const expected = [".", ...manifests.map(item => item.directory)].sort();
    if (version !== "9.0") errors.push({ code: "LOCKFILE_VERSION_UNSUPPORTED", expected: "9.0", actual: version });
    for (const importer of expected) {
      if (!importers.includes(importer)) errors.push({ code: "LOCKFILE_IMPORTER_MISSING", importer });
    }
    for (const importer of importers) {
      if (!expected.includes(importer)) warnings.push({ code: "LOCKFILE_IMPORTER_NOT_IN_WORKSPACE", importer });
    }
    if (!source.endsWith("\n")) errors.push({ code: "LOCKFILE_NOT_NEWLINE_TERMINATED" });
    lockfile = { present: true, version, importers, expectedImporters: expected, sha256: createHash("sha256").update(source).digest("hex") };
  }

  const migration = auditMigrationIntegrity(root);
  if (!migration.valid) {
    for (const item of migration.errors) errors.push({ code: "MIGRATION_INTEGRITY_FAILURE", detail: item });
  }
  return {
    phase: "P251",
    status: errors.length ? "BLOCKED" : "READY",
    nodeVersion,
    packageManager: rootManifest?.packageManager ?? null,
    workspacePatterns: patterns,
    workspacePackageCount: manifests.length,
    workspacePackages: manifests,
    lockfile,
    migration: { count: migration.migrationCount, rollbackCount: migration.rollbackCount, rollbackMissingCount: migration.rollbackMissingCount, inventorySha256: migration.inventorySha256, valid: migration.valid },
    errors,
    warnings,
    valid: errors.length === 0
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const report = auditFoundation();
    const outputIndex = process.argv.indexOf("--output");
    if (outputIndex >= 0 && process.argv[outputIndex + 1]) {
      const output = path.resolve(process.argv[outputIndex + 1]);
      fs.mkdirSync(path.dirname(output), { recursive: true });
      fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
    }
    console.log(JSON.stringify(report, null, 2));
    if (process.argv.includes("--strict") && !report.valid) process.exitCode = 1;
  } catch (error) {
    console.error("P251_FOUNDATION_AUDIT_ERROR", error.message);
    process.exitCode = 1;
  }
}

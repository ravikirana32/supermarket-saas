import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKIP = new Set([".git", "node_modules", ".next", "dist", "build", "coverage", ".expo"]);
const SECTIONS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];

function walk(directory, root, result = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP.has(entry.name)) walk(path.join(directory, entry.name), root, result);
    } else if (entry.isFile() && entry.name === "package.json") {
      result.push(path.relative(root, path.join(directory, entry.name)).split(path.sep).join("/"));
    }
  }
  return result;
}

function invalidSpecifier(value) {
  return typeof value !== "string" || !value.trim() ||
    /^(\*|latest|next)$/i.test(value.trim()) ||
    /^(https?:|git\+|git:|github:|file:|link:)/i.test(value.trim());
}

export function auditWorkspace(root = process.cwd()) {
  const rootManifest = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const manifests = walk(root, root).sort();
  const parsed = manifests.map(file => ({
    file,
    source: fs.readFileSync(path.join(root, file), "utf8"),
    manifest: JSON.parse(fs.readFileSync(path.join(root, file), "utf8"))
  }));
  const packages = new Map();
  const errors = [];
  for (const item of parsed) {
    const name = item.manifest.name;
    if (typeof name !== "string" || !name.trim()) errors.push({ code: "PACKAGE_NAME_MISSING", file: item.file });
    else if (packages.has(name)) errors.push({ code: "PACKAGE_NAME_DUPLICATE", file: item.file, packageName: name, firstFile: packages.get(name) });
    else packages.set(name, item.file);
  }
  const dependencyCount = Object.fromEntries(SECTIONS.map(section => [section, 0]));
  for (const item of parsed) {
    for (const section of SECTIONS) {
      for (const [name, specifier] of Object.entries(item.manifest[section] ?? {})) {
        dependencyCount[section]++;
        if (invalidSpecifier(specifier)) errors.push({ code: "DEPENDENCY_SPECIFIER_UNPINNED_OR_UNSUPPORTED", file: item.file, section, dependency: name });
        if (typeof specifier === "string" && specifier.startsWith("workspace:") && !packages.has(name)) {
          errors.push({ code: "WORKSPACE_DEPENDENCY_NOT_FOUND", file: item.file, dependency: name });
        }
      }
    }
  }
  const manager = rootManifest.packageManager ?? null;
  if (manager !== "pnpm@10.0.0") errors.push({ code: "PACKAGE_MANAGER_NOT_PINNED", expected: "pnpm@10.0.0", actual: manager });
  const manifestSha256 = createHash("sha256")
    .update(parsed.map(item => item.file + "\0" + item.source.replace(/\r\n/g, "\n")).join("\0"))
    .digest("hex");
  const lockPath = path.join(root, "pnpm-lock.yaml");
  const lockfile = fs.existsSync(lockPath)
    ? { status: "PRESENT", sha256: createHash("sha256").update(fs.readFileSync(lockPath)).digest("hex"), bytes: fs.statSync(lockPath).size }
    : { status: "MISSING", sha256: null, bytes: 0 };
  return { phase: "P236", packageManager: manager, manifestCount: parsed.length, packageCount: packages.size, dependencyCount, manifestSha256, lockfile, errors, valid: errors.length === 0 };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const report = auditWorkspace();
    const json = JSON.stringify(report, null, 2);
    console.log(json);
    const outputIndex = process.argv.indexOf("--output");
    if (outputIndex >= 0 && process.argv[outputIndex + 1]) {
      fs.mkdirSync(path.dirname(path.resolve(process.argv[outputIndex + 1])), { recursive: true });
      fs.writeFileSync(path.resolve(process.argv[outputIndex + 1]), json + "\n", { mode: 0o600 });
    }
    if (process.argv.includes("--strict") && !report.valid) process.exitCode = 1;
    if (process.argv.includes("--require-lockfile") && report.lockfile.status !== "PRESENT") {
      console.error("P236_LOCKFILE_REQUIRED: pnpm-lock.yaml is missing");
      process.exitCode = 1;
    }
  } catch (error) {
    console.error("P236_MANIFEST_AUDIT_ERROR", error.message);
    process.exitCode = 1;
  }
}

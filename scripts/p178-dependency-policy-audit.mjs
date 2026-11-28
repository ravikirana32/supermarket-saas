import { readFile, readdir } from "node:fs/promises";
import { resolve, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const packages = [];
async function walk(dir) {
  let entries = [];
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const entry of entries) {
    if (["node_modules", ".git", "dist", "build", "coverage"].includes(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await walk(path);
    else if (entry.name === "package.json") packages.push(path);
  }
}
for (const dir of ["apps", "backend", "packages"]) await walk(resolve(root, dir));
packages.push(resolve(root, "package.json"));
const declarations = new Map(), errors = [], warnings = [];
const records = [];
for (const path of [...new Set(packages)].sort()) {
  const rel = relative(root, path).replaceAll("\\", "/");
  const data = JSON.parse(await readFile(path, "utf8"));
  records.push({ path: rel, name: data.name ?? null });
  for (const section of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
    for (const [name, spec] of Object.entries(data[section] ?? {})) {
      if (!declarations.has(name)) declarations.set(name, []);
      declarations.get(name).push({ package: data.name ?? rel, path: rel, section, spec });
      if (/^(latest|next|canary|beta|alpha|https?:|git\+)/i.test(spec)) warnings.push(`FLOATING_OR_REMOTE_SPEC:${name}:${rel}:${spec}`);
      if (/^[~^*]/.test(spec) || spec === "*" || spec.includes("x")) warnings.push(`RANGED_VERSION_REQUIRES_LOCKFILE:${name}:${rel}:${spec}`);
    }
  }
}
const shared = [];
for (const [name, uses] of [...declarations.entries()].sort(([a],[b])=>a.localeCompare(b))) {
  if (uses.length > 1) {
    const specs = [...new Set(uses.map(x=>x.spec))].sort();
    shared.push({ name, declarationCount: uses.length, distinctSpecs: specs, consistentSpec: specs.length === 1, declarations: uses });
    if (specs.length > 1) warnings.push(`SHARED_DEPENDENCY_SPEC_DRIFT:${name}:${specs.join("|")}`);
  }
}
const summary = {
  phase: "P178",
  packageManifestCount: records.length,
  dependencyNameCount: declarations.size,
  sharedDependencyNameCount: shared.length,
  sharedDependencySpecDriftCount: shared.filter(x=>!x.consistentSpec).length,
  exactDeclarationCount: [...declarations.values()].flat().filter(x=>/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(x.spec)).length,
  rangedOrNonExactDeclarationCount: [...declarations.values()].flat().filter(x=>!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(x.spec)).length,
  packageManifests: records,
  sharedDependencies: shared,
  warnings,
  errors,
  manifestInventorySha256: createHash("sha256").update(JSON.stringify(records)).digest("hex")
};
console.log(JSON.stringify(summary, null, 2));
if (errors.length) process.exitCode = 1;
else console.log("PASS: dependency declaration policy inventory completed. Range consistency is advisory; resolved versions require a real lockfile.");

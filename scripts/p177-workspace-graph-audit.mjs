import { readFile, readdir } from "node:fs/promises";
import { resolve, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const errors = [], warnings = [], packages = [];
const roots = ["apps", "backend", "packages"];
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
for (const dir of roots) await walk(resolve(root, dir));
packages.push(resolve(root, "package.json"));

const records = [];
for (const path of [...new Set(packages)].sort()) {
  const rel = relative(root, path).replaceAll("\\", "/");
  try {
    const data = JSON.parse(await readFile(path, "utf8"));
    records.push({ path: rel, data });
    if (!data.name) errors.push(`MISSING_PACKAGE_NAME:${rel}`);
    if (data.packageManager && rel !== "package.json") errors.push(`PACKAGE_MANAGER_NOT_ROOT:${rel}`);
    if (data.engines?.node && typeof data.engines.node !== "string") errors.push(`INVALID_NODE_ENGINE_RANGE:${rel}`);
    for (const [section, deps] of Object.entries({
      dependencies: data.dependencies ?? {},
      devDependencies: data.devDependencies ?? {},
      optionalDependencies: data.optionalDependencies ?? {},
      peerDependencies: data.peerDependencies ?? {}
    })) {
      for (const [name, spec] of Object.entries(deps)) {
        if (typeof spec !== "string" || !spec.trim()) errors.push(`INVALID_DEPENDENCY_SPEC:${rel}:${section}:${name}`);
        if (/^(file:|link:)\.\.?\//.test(spec)) warnings.push(`RELATIVE_LOCAL_DEPENDENCY_REQUIRES_REVIEW:${rel}:${name}:${spec}`);
        if (/^(git\+|https?:)/i.test(spec)) warnings.push(`REMOTE_TARBALL_OR_GIT_DEPENDENCY_REQUIRES_REVIEW:${rel}:${name}`);
      }
    }
  } catch (error) {
    errors.push(`INVALID_PACKAGE_JSON:${rel}:${error.message}`);
  }
}
const byName = new Map();
for (const record of records) {
  const name = record.data.name;
  if (!name) continue;
  if (byName.has(name)) errors.push(`DUPLICATE_PACKAGE_NAME:${name}`);
  else byName.set(name, record);
}
const graph = new Map(records.filter(r => r.path !== "package.json" && r.data.name).map(r => [r.data.name, new Set()]));
for (const record of records) {
  const name = record.data.name;
  if (!name || record.path === "package.json") continue;
  for (const section of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
    for (const [dep, spec] of Object.entries(record.data[section] ?? {})) {
      if (!dep.startsWith("@supermarket/")) continue;
      if (!byName.has(dep)) errors.push(`UNRESOLVED_INTERNAL_WORKSPACE_DEPENDENCY:${record.path}:${dep}`);
      else if (!["workspace:*", "workspace:^", "workspace:~"].includes(spec) && !/^workspace:[^/]+$/.test(spec)) {
        errors.push(`INTERNAL_DEPENDENCY_NOT_WORKSPACE_PROTOCOL:${record.path}:${dep}:${spec}`);
      }
      if (graph.has(dep) && graph.has(name)) graph.get(name).add(dep);
    }
  }
}
const visiting = new Set(), visited = new Set(), cycleNodes = new Set();
function visit(node, stack = []) {
  if (visiting.has(node)) { for (const n of stack.slice(stack.indexOf(node))) cycleNodes.add(n); cycleNodes.add(node); return; }
  if (visited.has(node)) return;
  visiting.add(node);
  for (const dep of graph.get(node) ?? []) visit(dep, [...stack, node]);
  visiting.delete(node); visited.add(node);
}
for (const node of graph.keys()) visit(node);
if (cycleNodes.size) errors.push(`WORKSPACE_DEPENDENCY_CYCLE:${[...cycleNodes].sort().join(",")}`);

const rootManifest = records.find(r => r.path === "package.json")?.data;
if (rootManifest?.packageManager !== "pnpm@10.0.0") errors.push("ROOT_PACKAGE_MANAGER_MUST_BE_PNPM_10_0_0");
const workspaceText = await readFile(resolve(root, "pnpm-workspace.yaml"), "utf8");
for (const glob of ["apps/*", "backend/*", "packages/*"]) if (!workspaceText.includes(glob)) errors.push(`WORKSPACE_GLOB_MISSING:${glob}`);

const graphNodes = [...graph.keys()].sort();
const report = {
  phase: "P177",
  generatedAt: new Date().toISOString(),
  packageCount: records.length,
  workspacePackageCount: graph.size,
  uniquePackageNames: byName.size,
  workspaceDependencyEdges: [...graph.values()].reduce((n, set) => n + set.size, 0),
  dependencyGraphAcyclic: cycleNodes.size === 0,
  packages: records.map(r => ({
    path: r.path, name: r.data.name ?? null,
    nodeEngine: r.data.engines?.node ?? null,
    packageManager: r.data.packageManager ?? null,
    dependencyCount: ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]
      .reduce((n, key) => n + Object.keys(r.data[key] ?? {}).length, 0)
  })),
  graphNodes, warnings, errors
};
console.log(JSON.stringify(report, null, 2));
if (errors.length) process.exitCode = 1;
else console.log("PASS: package manifests and internal workspace dependency graph are structurally consistent. This does not prove dependency resolution or build success.");

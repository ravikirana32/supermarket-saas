import { readFile, access } from "node:fs/promises";
import { constants } from "node:fs";
import { resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const targets = [
  { name: "@supermarket/api", path: "backend/api", required: ["build", "typecheck"], config: ["tsconfig.json"] },
  { name: "@supermarket/superadmin", path: "apps/superadmin", required: ["build", "typecheck"], config: ["vite.config.ts"] },
  { name: "@supermarket/storefront", path: "apps/storefront", required: ["build"], config: ["vite.config.ts", "tsconfig.json"] },
  { name: "@supermarket/pos-desktop", path: "apps/pos-desktop", required: ["build"], config: ["vite.config.ts", "tsconfig.json", "tsconfig.renderer.json"] },
  { name: "@supermarket/customer-mobile", path: "apps/customer-mobile", required: ["typecheck", "build:tenant"], config: ["tsconfig.json", "app.json"] }
];
const results = [];
for (const target of targets) {
  const manifestPath = resolve(root, target.path, "package.json");
  let manifest;
  try { manifest = JSON.parse(await readFile(manifestPath, "utf8")); }
  catch (error) {
    results.push({ ...target, status: "ERROR", errors: [`PACKAGE_MANIFEST_UNREADABLE:${error.message}`] });
    continue;
  }
  const errors = [], missingConfigs = [];
  if (manifest.name !== target.name) errors.push(`PACKAGE_NAME_MISMATCH:${manifest.name}`);
  for (const script of target.required) if (!manifest.scripts?.[script]) errors.push(`REQUIRED_SCRIPT_MISSING:${script}`);
  for (const config of target.config) {
    try { await access(resolve(root, target.path, config), constants.F_OK); }
    catch { missingConfigs.push(config); }
  }
  if (missingConfigs.length) errors.push(`CONFIG_FILES_MISSING:${missingConfigs.join(",")}`);
  results.push({
    name: target.name, path: target.path,
    requiredScripts: target.required,
    availableScripts: Object.keys(manifest.scripts ?? {}).filter(s => ["build", "typecheck", "build:tenant"].includes(s)),
    configFiles: target.config,
    status: errors.length ? "BLOCKED" : "READY_FOR_DEPENDENCY_INSTALL",
    errors
  });
}
const summary = {
  phase: "P179",
  targetCount: results.length,
  manifestAndScriptReadyCount: results.filter(x => x.status === "READY_FOR_DEPENDENCY_INSTALL").length,
  blockedCount: results.filter(x => x.status !== "READY_FOR_DEPENDENCY_INSTALL").length,
  targets: results,
  note: "READY_FOR_DEPENDENCY_INSTALL means only that expected manifests/scripts/configs exist. It does not establish dependency installation or successful builds."
};
console.log(JSON.stringify(summary, null, 2));
if (summary.blockedCount) process.exitCode = 1;
else console.log("PASS: all five workspace targets expose required build/typecheck entry points and configuration files.");

import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root = resolve(fileURLToPath(new URL("../", import.meta.url)));
const args = process.argv.slice(2);
const registryIndex = args.indexOf("--registry");
const approvedRegistry = registryIndex >= 0 ? args[registryIndex + 1] : "";
if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?\/?$/.test(approvedRegistry) || /@/.test(approvedRegistry)) {
  console.error("BLOCKED: pass --registry with a credential-free HTTPS registry origin.");
  process.exit(2);
}
const lock = await readFile(resolve(root, "pnpm-lock.yaml"), "utf8");
const pkg = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
const errors = [];
if (pkg.packageManager !== "pnpm@10.0.0") errors.push("ROOT_PACKAGE_MANAGER_DRIFT");
if (!/^lockfileVersion:\s*['"]?9\./m.test(lock)) errors.push("UNEXPECTED_OR_MISSING_LOCKFILE_VERSION");
if (!/^importers:\s*$/m.test(lock)) errors.push("IMPORTERS_SECTION_MISSING");
if (/^    resolution:\s*\{\s*integrity:\s*['"]?['"]?\s*\}/m.test(lock)) errors.push("EMPTY_INTEGRITY_FIELD");
const urls = [...lock.matchAll(/https?:\/\/[^\s"'`,]+/g)].map(m => m[0].replace(/[),]+$/, ""));
const origin = value => { try { return new URL(value).origin; } catch { return ""; } };
const approvedOrigin = origin(approvedRegistry);
const disallowed = urls.filter(url => {
  const parsed = new URL(url);
  return parsed.protocol !== "https:" || parsed.username || parsed.password || origin(url) !== approvedOrigin;
});
if (disallowed.length) errors.push(`REGISTRY_URLS_OUTSIDE_APPROVED_ORIGIN:${disallowed.length}`);
if (/npmAuthToken|_authToken|password\s*:/i.test(lock)) errors.push("POSSIBLE_CREDENTIAL_IN_LOCKFILE");
const importers = [...lock.matchAll(/^  ([^#\s][^:]*):\s*$/gm)].map(m => m[1]).filter(x => x !== "importers");
const integrityCount = (lock.match(/integrity:/g) || []).length;
const summary = {
  phase: "P176",
  lockfileSha256: createHash("sha256").update(lock).digest("hex"),
  lockfileVersion: lock.match(/^lockfileVersion:\s*['"]?([^'"\n]+)/m)?.[1]?.trim() ?? null,
  importerEntryCount: importers.length,
  httpsUrlCount: urls.length,
  integrityEntryCount: integrityCount,
  approvedRegistryOrigin: approvedOrigin,
  disallowedRegistryUrlCount: disallowed.length,
  errors
};
console.log(JSON.stringify(summary, null, 2));
if (errors.length) process.exitCode = 1;
else console.log("PASS: basic lockfile structure, credential scan and approved-registry origin checks passed. Human review of package versions, advisories and peer metadata is still required.");

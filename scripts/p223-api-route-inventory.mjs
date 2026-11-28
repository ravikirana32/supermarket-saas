import fs from "node:fs";
import path from "node:path";
export function buildApiRouteInventory(root = process.cwd()) {
  const source = fs.readFileSync(path.join(root, "backend/api/src/server.ts"), "utf8");
  const imported = new Set();
  for (const match of source.matchAll(/import\s*\{([^}]+)\}\s*from/g)) {
    for (const token of match[1].split(",")) { const name = token.trim().split(/\s+as\s+/).at(-1); if (name && /Router$/.test(name)) imported.add(name); }
  }
  const mounted = new Set([...source.matchAll(/app\.use\(\s*["'][^"']+["']\s*,\s*([A-Za-z0-9]+Router)\s*\)/g)].map(m => m[1]));
  return { phase:"P223", importedRouterCount:imported.size, mountedRouterCount:mounted.size, unmounted:[...imported].filter(n=>!mounted.has(n)).sort(), mountedWithoutImport:[...mounted].filter(n=>!imported.has(n)).sort() };
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) { const r=buildApiRouteInventory(); console.log(JSON.stringify(r,null,2)); if(process.argv.includes("--strict")&&(r.unmounted.length||r.mountedWithoutImport.length)) process.exitCode=1; }

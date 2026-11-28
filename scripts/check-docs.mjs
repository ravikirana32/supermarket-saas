
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
const root = "docs";
let count = 0;
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) await walk(p);
    else if (entry.name.endsWith(".md")) {
      const body = await readFile(p, "utf8");
      if (!body.trim()) throw new Error(`Empty documentation: ${p}`);
      count++;
    }
  }
}
await walk(root);
console.log(`PASS documentation check: ${count} non-empty Markdown files`);

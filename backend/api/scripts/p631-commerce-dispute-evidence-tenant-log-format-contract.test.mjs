import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-evidence-reconciliation-worker.ts",import.meta.url),"utf8");
test("P631 tenant-level evidence worker errors terminate as separate JSON log lines",()=>{
 assert.ok(worker.includes(String.raw`+"\\n"`)===false,"must not emit a literal backslash-n sequence");
 assert.match(worker,/scope:"tenant".*slice\(0,160\)\)\+"\\n"/);
});

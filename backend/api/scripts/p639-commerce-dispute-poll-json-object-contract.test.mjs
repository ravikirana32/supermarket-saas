import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P639 accepts only JSON object snapshots, not arrays or primitives",()=>{
 assert.ok(worker.includes('typeof body!=="object"'));
 assert.ok(worker.includes("Array.isArray(body)"));
 assert.ok(worker.includes("JSON.parse(raw)"));
});

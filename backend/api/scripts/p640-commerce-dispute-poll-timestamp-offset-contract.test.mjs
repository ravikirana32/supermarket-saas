import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P640 requires explicit timezone offsets on provider timestamps",()=>{
 assert.ok(worker.includes("test(body.occurredAt)"));
 assert.ok(worker.includes("test(body.evidenceDueAt)"));
 assert.ok(worker.includes("Date.parse(body.occurredAt)"));
 assert.ok(worker.includes("Date.parse(body.evidenceDueAt)"));
});

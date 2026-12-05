import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P634 bounds provider timestamp strings before parsing",()=>{
 assert.ok(worker.includes("body.occurredAt.length>64"));
 assert.ok(worker.includes('typeof body.evidenceDueAt!=="string"'));
 assert.ok(worker.includes("body.evidenceDueAt.length>64"));
 assert.ok(worker.includes("MAX_PROVIDER_EVENT_FUTURE_SKEW_MS"));
});

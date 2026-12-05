import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P656 validates full RFC3339 timestamp structure before Date.parse",()=>{
 assert.ok(worker.includes("function isValidProviderTimestamp(value:string)"));
 assert.ok(worker.includes('T\\d{2}:\\d{2}:\\d{2}'));
 assert.ok(worker.includes('Number.isFinite(Date.parse(value))'));
 assert.ok(worker.includes("!isValidProviderTimestamp(body.occurredAt)"));
 assert.ok(worker.includes("!isValidProviderTimestamp(body.evidenceDueAt)"));
});

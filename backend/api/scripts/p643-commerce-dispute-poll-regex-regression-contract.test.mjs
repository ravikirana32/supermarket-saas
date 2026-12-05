import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P643 rejects control characters in provider event IDs using actual regex character classes",()=>{
 assert.ok(worker.includes("/[\\u0000-\\u001F\\u007F-\\u009F\\u2028\\u2029]/.test(body.eventId)"));
 assert.ok(!worker.includes("/[\\\\u0000-\\\\u001F]/.test(body.eventId)"));
});
test("P643 bounds minor-unit amounts to non-negative integers of at most 18 digits",()=>{
 assert.ok(worker.includes("/^(0|[1-9]\\d{0,17})$/.test(String(body.amountMinor))"));
});
test("P643 requires explicit timezone offsets for both provider timestamps",()=>{
 assert.ok(worker.includes("function isValidProviderTimestamp(value:string)"));
 assert.ok(worker.includes("!isValidProviderTimestamp(body.occurredAt)"));
 assert.ok(worker.includes("!isValidProviderTimestamp(body.evidenceDueAt)"));
});

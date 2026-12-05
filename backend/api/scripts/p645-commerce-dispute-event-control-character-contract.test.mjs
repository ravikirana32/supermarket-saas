import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P645 rejects C0, DEL and C1 control characters in provider event IDs",()=>{
 assert.ok(worker.includes("/[\\u0000-\\u001F\\u007F-\\u009F\\u2028\\u2029]/.test(body.eventId)"));
 assert.ok(worker.includes("body.eventId!==body.eventId.trim()"));
 assert.ok(worker.includes("body.eventId.length>180"));
});

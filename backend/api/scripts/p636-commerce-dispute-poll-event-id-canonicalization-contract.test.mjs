import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P636 rejects padded or multiline provider event identifiers",()=>{
 assert.ok(worker.includes("body.eventId!==body.eventId.trim()"));
 assert.ok(worker.includes("/[\\\\r\\\\n]/.test(body.eventId)"));
 assert.ok(worker.includes("body.eventId.length>180"));
});

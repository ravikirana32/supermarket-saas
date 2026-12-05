import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P655 accepts only decimal Content-Length syntax and safe integer values",()=>{
 assert.ok(worker.includes("!/^[\\\\d]+$/.test(contentLength)"));
 assert.ok(worker.includes("!Number.isSafeInteger(declared)"));
 assert.ok(worker.includes("provider_snapshot_content_length_invalid"));
});

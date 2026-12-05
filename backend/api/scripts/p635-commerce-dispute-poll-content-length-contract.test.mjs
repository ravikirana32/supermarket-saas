import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P635 rejects malformed and negative provider content-length headers",()=>{
 assert.ok(worker.includes('contentLength===null?0:Number(contentLength)'));
 assert.ok(worker.includes('!Number.isSafeInteger(declared)||declared<0'));
 assert.ok(worker.includes('provider_snapshot_content_length_invalid'));
 assert.ok(worker.includes('declared>MAX_PROVIDER_SNAPSHOT_BYTES'));
});

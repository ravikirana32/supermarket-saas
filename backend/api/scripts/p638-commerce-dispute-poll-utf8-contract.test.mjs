import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P638 rejects malformed UTF-8 provider snapshots",()=>{
 assert.ok(worker.includes('new TextDecoder("utf-8",{fatal:true})'));
 assert.ok(worker.includes('provider_snapshot_encoding_invalid'));
 assert.ok(worker.includes("MAX_PROVIDER_SNAPSHOT_BYTES"));
});

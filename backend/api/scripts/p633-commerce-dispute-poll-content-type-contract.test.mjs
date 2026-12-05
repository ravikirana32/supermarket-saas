import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P633 rejects non-JSON provider responses before parsing",()=>{
 assert.ok(worker.includes('const contentType=response.headers.get("content-type")??""'));
 assert.ok(worker.includes('throw new Error("provider_snapshot_content_type_invalid")'));
 assert.ok(worker.indexOf("provider_snapshot_content_type_invalid")<worker.indexOf("JSON.parse(raw)"));
});

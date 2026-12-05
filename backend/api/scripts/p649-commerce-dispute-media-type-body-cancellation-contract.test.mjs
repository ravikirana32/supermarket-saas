import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P649 cancels response bodies with unsupported media types",()=>{
 assert.ok(worker.includes('await response.body?.cancel();throw new Error("provider_snapshot_content_type_invalid")'));
});

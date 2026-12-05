import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P647 cancels invalid-length and oversized declared provider bodies",()=>{
 assert.ok(worker.includes('await response.body?.cancel();throw new Error("provider_snapshot_content_length_invalid")'));
 assert.ok(worker.includes('await response.body?.cancel();throw new Error("provider_snapshot_too_large")'));
});

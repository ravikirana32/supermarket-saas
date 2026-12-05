import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P653 treats response-body cancellation as best-effort and preserves primary errors",()=>{
 assert.ok(worker.includes("async function cancelResponseBody(response:Response){try{await response.body?.cancel();}catch{"));
 assert.ok(worker.includes('await cancelResponseBody(response);throw new Error("provider_snapshot_content_length_invalid")'));
 assert.ok(worker.includes('await cancelResponseBody(response);throw new Error("provider_snapshot_too_large")'));
 assert.ok(worker.includes('await cancelResponseBody(response);throw new Error("provider_snapshot_content_type_invalid")'));
});

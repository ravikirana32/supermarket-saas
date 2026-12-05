import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P637 provider request timeout is environment-configurable and bounded",()=>{
 assert.ok(worker.includes("COMMERCE_DISPUTE_PROVIDER_REQUEST_TIMEOUT_MS"));
 assert.ok(worker.includes("10000,1000,30000"));
 assert.ok(worker.includes("AbortSignal.timeout(providerTimeoutMs)"));
 assert.ok(!worker.includes("AbortSignal.timeout(10000)"));
});

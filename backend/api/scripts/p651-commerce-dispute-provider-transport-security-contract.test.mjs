import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P651 preserves the governed HTTPS provider transport boundary",()=>{
 assert.ok(worker.includes('url.protocol!=="https:"'));
 assert.ok(worker.includes('fetch(endpoint,{redirect:"error"'));
 assert.ok(worker.includes('authorization:`Bearer ${adapter.apiToken}`'));
 assert.ok(worker.includes('"x-provider-operation-id":operationId'));
 assert.ok(worker.includes("AbortSignal.timeout(providerTimeoutMs)"));
});

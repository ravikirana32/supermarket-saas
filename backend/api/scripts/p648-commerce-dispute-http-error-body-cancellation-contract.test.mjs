import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P648 cancels unsuccessful provider HTTP response bodies",()=>{
 assert.ok(worker.includes('if(!response.ok){await response.body?.cancel();throw new Error(`provider_http_${response.status}`);}'));
});

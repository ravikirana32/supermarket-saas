import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P677 keeps the provider poll lease alive beyond the bounded request timeout",()=>{
 assert.match(worker,/providerTimeoutMs=bounded\(process\.env\.COMMERCE_DISPUTE_PROVIDER_REQUEST_TIMEOUT_MS,10000,1000,30000\)/);
 assert.match(worker,/leaseMs=Math\.max\(bounded\(process\.env\.COMMERCE_DISPUTE_PROVIDER_POLL_LEASE_MS,60000,15000,300000\),providerTimeoutMs\+15000\)/);
});

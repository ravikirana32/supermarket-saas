import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P660 centralizes encoded provider dispute endpoint construction",()=>{
 assert.ok(worker.includes("function buildProviderDisputeEndpoint(baseUrl:string,disputeId:string)"));
 assert.ok(worker.includes('return new URL(`disputes/${encodeURIComponent(disputeId)}`,base);'));
 assert.ok(worker.includes("buildProviderDisputeEndpoint(adapter.baseUrl,String(d.provider_dispute_id))"));
});

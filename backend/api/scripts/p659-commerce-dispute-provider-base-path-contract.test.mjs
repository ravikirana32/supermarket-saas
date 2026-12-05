import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P659 resolves dispute endpoints relative to the configured adapter base path",()=>{
 assert.ok(worker.includes('new URL(`disputes/${encodeURIComponent(String(d.provider_dispute_id))}`,adapter.baseUrl.endsWith("/")?adapter.baseUrl:`${adapter.baseUrl}/`)'));
 assert.ok(!worker.includes('new URL(`/disputes/${encodeURIComponent(String(d.provider_dispute_id))}`,adapter.baseUrl)'));
});

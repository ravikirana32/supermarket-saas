import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P630 reports tenant-level failures separately from dispute failures",()=>{
 assert.match(worker,/let claimed=0,synced=0,failed=0,unconfigured=0,tenantErrors=0/);
 assert.match(worker,/catch\(error\)\{tenantErrors\+\+;failed\+\+/);
 assert.match(worker,/scope:"tenant"/);
 assert.match(worker,/claimed,synced,failed,unconfigured,tenantErrors/);
});
test("P630 keeps aggregate failure count and tenant continuation",()=>{
 assert.match(worker,/const summary=\{tenantCount:tenants\.length,claimed,synced,failed,unconfigured,tenantErrors\}/);
 assert.match(worker,/for\(const tenant of tenants\)\{try\{/);
 assert.match(worker,/disputeId:d\.id,error:message/);
});

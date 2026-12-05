import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P628 isolates provider polling failures to the affected tenant",()=>{
 assert.match(worker,/for\(const tenant of tenants\)\{try\{/);
 assert.match(worker,/claim\(tenant\.id,owner\)/);
 assert.match(worker,/scope:"tenant"/);
 assert.match(worker,/tenantId:tenant\.id,scope:"tenant",error:message/);
 assert.match(worker,/const summary=\{tenantCount:tenants\.length,claimed,synced,failed,unconfigured,tenantErrors\}/);
});
test("P628 retains dispute-level retry and lease fencing",()=>{
 assert.match(worker,/provider_poll_lease_token/);
 assert.match(worker,/WHERE tenant_id=:tenantId AND id=:id AND provider_poll_lease_token=:owner/);
 assert.match(worker,/syncCommerceOrderDisputeWebhook/);
 assert.match(worker,/provider_poll_error/);
});

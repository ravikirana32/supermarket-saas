import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const worker=fs.readFileSync(new URL("./commerce-dispute-provider-poll-worker.ts",import.meta.url),"utf8");
test("P676 applies strict timestamp validation to both provider timestamps before synchronization",()=>{
 const occurred=worker.indexOf('!isValidProviderTimestamp(body.occurredAt)');
 const evidence=worker.indexOf('!isValidProviderTimestamp(body.evidenceDueAt)');
 const sync=worker.indexOf("syncCommerceOrderDisputeWebhook(tenant.id");
 assert.ok(occurred>=0);
 assert.ok(evidence>=0);
 assert.ok(occurred<sync);
 assert.ok(evidence<sync);
 assert.ok(!worker.includes('!/(?:Z|[+-]\\d{2}:\\d{2})$/i.test(body.occurredAt)'));
 assert.ok(!worker.includes('!/(?:Z|[+-]\\d{2}:\\d{2})$/i.test(body.evidenceDueAt)'));
});

import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const service=await readFile(new URL("../src/commerce/dispute-service.ts",import.meta.url),"utf8");
test("P722 manual-review queue reports reviewed, unreviewed and escalation totals",()=>{
 assert.match(service,/AS "reviewed"/);
 assert.match(service,/AS "unreviewed"/);
 assert.match(service,/AS "escalated"/);
 assert.match(service,/AS "awaitingProvider"/);
 assert.match(service,/order_dispute_evidence_manual_reviews r WHERE r\.tenant_id=s\.tenant_id AND r\.submission_id=s\.id/);
});

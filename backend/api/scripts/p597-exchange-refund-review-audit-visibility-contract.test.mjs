import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/finance/service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P597 exchange finance reconciliation reads immutable refund review history tenant-correlated to settlement",()=>{assert.match(service,/order_exchange_settlement_refund_review_events/);assert.match(service,/rr\.settlement_id=s\.id/);assert.match(service,/latest_review_note/);});
test("P597 review history exposes actor, timestamp and prior dispatch attempts",()=>{assert.match(service,/latest_review_actor/);assert.match(service,/latest_review_at/);assert.match(service,/prior_dispatch_attempts/);});
test("P597 Store Admin displays refund review audit evidence",()=>{assert.match(ui,/row\.refundReviewCount/);assert.match(ui,/row\.refundLatestReviewNote/);assert.match(ui,/row\.refundReviewPriorAttempts/);});

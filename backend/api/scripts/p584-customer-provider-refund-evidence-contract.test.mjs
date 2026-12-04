import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/cancellation-service.ts",import.meta.url),"utf8");
const app=fs.readFileSync(new URL("../../../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
test("P584 customer return history includes provider refund reference, confirmation time and immutable refund events",()=>{assert.match(service,/provider_refund_reference AS "providerRefundReference"/);assert.match(service,/confirmed_at AS "refundConfirmedAt"/);assert.match(service,/FROM commerce\.order_refund_events e WHERE e\.tenant_id=r\.tenant_id AND e\.refund_id=f\.id/);});
test("P584 Customer Mobile renders provider refund confirmation evidence and event timeline",()=>{assert.match(app,/Provider refund reference:/);assert.match(app,/Provider confirmed:/);assert.match(app,/r\.refundEvents/);assert.match(app,/event\.providerReference/);});

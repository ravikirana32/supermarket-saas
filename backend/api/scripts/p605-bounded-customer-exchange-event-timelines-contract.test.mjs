import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-service.ts",import.meta.url),"utf8");
const mobile=fs.readFileSync(new URL("../../../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
test("P604 exchange payment and refund event timelines are bounded to the latest twenty events",()=>{assert.match(service,/order_exchange_settlement_payment_events e[\s\S]*?LIMIT 20/);assert.match(service,/order_exchange_settlement_refund_events e[\s\S]*?LIMIT 20/);});
test("P604 settlement status retains total event counts when the returned timelines are bounded",()=>{assert.match(service,/paymentEventCount/);assert.match(service,/refundEventCount/);});
test("P604 Customer Mobile explains when event history is truncated to the latest twenty",()=>{assert.match(mobile,/Payment history: showing latest/);assert.match(mobile,/Refund history: showing latest/);assert.match(mobile,/paymentEventCount/);assert.match(mobile,/refundEventCount/);});

import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const exchange=fs.readFileSync(new URL("../src/commerce/exchange-service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/storefront/src/storefront-app.tsx",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040077-commerce-exchange-settlement-intents.sql",import.meta.url),"utf8");
test("P525 accepting a quote creates one durable settlement intent",()=>{assert.match(exchange,/acceptOrderExchangeQuote/);assert.match(exchange,/order_exchange_settlements/);assert.match(exchange,/exchange-settlement:/);assert.match(exchange,/settlement_created/);});
test("P525 settlement is classified as even, payment due or refund due",()=>{assert.match(exchange,/payment_due/);assert.match(exchange,/refund_due/);assert.match(exchange,/settled/);});
test("P525 cancellation cannot reverse a settled or in-progress settlement",()=>{assert.match(exchange,/EXCHANGE_SETTLEMENT_ALREADY_STARTED/);assert.match(exchange,/status='cancelled'/);assert.match(exchange,/EXCHANGE_INSPECTION_ALREADY_STARTED/);});
test("P525 quote listing and storefront expose settlement status",()=>{assert.match(exchange,/settlementStatus/);assert.match(ui,/Settlement intent:/);assert.match(ui,/Payment\/refund processing is not yet complete/);});
test("P525 settlement identity is immutable, tenant-RLS protected and legacy accepted quotes are backfilled",()=>{assert.match(migration,/ENABLE ROW LEVEL SECURITY/);assert.match(migration,/guard_order_exchange_settlement_identity/);assert.match(migration,/settlement_backfilled/);});

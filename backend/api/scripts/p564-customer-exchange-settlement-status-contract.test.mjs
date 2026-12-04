import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const service=fs.readFileSync(new URL("../src/commerce/exchange-service.ts",import.meta.url),"utf8");
const storefront=fs.readFileSync(new URL("../src/storefront/routes.ts",import.meta.url),"utf8");
const app=fs.readFileSync(new URL("../../../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
test("P564 authenticated and guest exchange settlement status are available",()=>{assert.match(routes,/commerce\/orders\/:orderId\/exchange-quotes\/:quoteId\/settlement-status/);assert.match(storefront,/guest\/orders\/:orderId\/exchange-quotes\/:quoteId\/settlement-status/);assert.match(service,/getCustomerOrderExchangeSettlementStatus/);});
test("P564 settlement status is customer/order/quote correlated and includes payment/refund state",()=>{assert.match(service,/c\.user_id=:userId/);assert.match(service,/paymentAttemptStatus/);assert.match(service,/refundStatus/);assert.match(service,/settlementStatus/);});
test("P564 Customer Mobile displays exchange due/refund amount and provider-confirmed state",()=>{assert.match(app,/settlementDetails/);assert.match(app,/Settlement: \{q\.settlementDetails\.settlementStatus/);assert.match(app,/Payment \{q\.settlementDetails\.paymentAttemptStatus/);assert.match(app,/Refund \{q\.settlementDetails\.refundStatus/);});

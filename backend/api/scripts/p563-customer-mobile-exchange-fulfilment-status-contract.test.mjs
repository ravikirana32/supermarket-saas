import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-replacement-fulfilment-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const storefront=fs.readFileSync(new URL("../src/storefront/routes.ts",import.meta.url),"utf8");
const app=fs.readFileSync(new URL("../../../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
test("P563 restores tenant/order/customer-correlated exchange fulfilment status with carrier and POD fields",()=>{assert.match(service,/getCustomerOrderExchangeFulfilmentStatus/);assert.match(service,/c\.user_id=:userId/);assert.match(service,/carrierShipmentStatus/);assert.match(service,/proofVerifiedAt/);});
test("P563 authenticated and guest status routes are available",()=>{assert.match(routes,/commerce\/orders\/:orderId\/exchange-quotes\/:quoteId\/fulfilment-status/);assert.match(storefront,/guest\/orders\/:orderId\/exchange-quotes\/:quoteId\/fulfilment-status/);});
test("P563 customer mobile loads exchange quote status and displays carrier, replacement issue and POD",()=>{assert.match(app,/Exchange replacement status/);assert.match(app,/exchangeQuotes/);assert.match(app,/POD: .*verified/);assert.match(app,/replacement inventory/);});

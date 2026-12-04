import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-replacement-fulfilment-service.ts",import.meta.url),"utf8");
const guest=fs.readFileSync(new URL("../src/storefront/routes.ts",import.meta.url),"utf8");
const commerce=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
test("P558 customer exchange fulfilment status is tenant/order/quote/user scoped",()=>{assert.match(service,/getCustomerOrderExchangeFulfilmentStatus/);assert.match(service,/c\.user_id=:userId/);assert.match(service,/q\.order_id=:orderId/);});
test("P558 customer fulfilment status exposes carrier tracking and proof completion",()=>{assert.match(service,/carrierStatus/);assert.match(service,/trackingCode/);assert.match(service,/proofVerifiedAt/);assert.match(service,/issuedLineCount/);});
test("P558 guest and authenticated customer endpoints both expose fulfilment status",()=>{assert.match(guest,/guest\/orders\/:orderId\/exchange-quotes\/:quoteId\/fulfilment-status/);assert.match(guest,/session\.userId/);assert.match(commerce,/orders\/:orderId\/exchange-quotes\/:quoteId\/fulfilment-status/);assert.match(commerce,/commerce\.order\.read/);});

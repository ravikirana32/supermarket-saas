import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/service.ts",import.meta.url),"utf8");
const app=fs.readFileSync(new URL("../../../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const guest=fs.readFileSync(new URL("../src/storefront/routes.ts",import.meta.url),"utf8");
test("P567 customer order details expose order-line and variant identifiers for exchange request selection",()=>{assert.match(service,/SELECT id,variant_id,line_number,sku,product_name/);});
test("P567 Customer Mobile requests exchange quotes with selected return and replacement lines",()=>{assert.match(app,/Request an exchange/);assert.match(app,/requestExchangeQuote/);assert.match(app,/returnLines:\[\{orderLineId:exchangeRequestReturnLineId/);assert.match(app,/replacementLines:\[\{variantId:exchangeRequestReplacementVariantId/);assert.match(app,/Request exchange quote/);});
test("P567 quote request uses authenticated and guest exchange quote endpoints",()=>{assert.match(routes,/commerce\/orders\/\:orderId\/exchange-quotes/);assert.match(guest,/guest\/orders\/\:orderId\/exchange-quotes/);});

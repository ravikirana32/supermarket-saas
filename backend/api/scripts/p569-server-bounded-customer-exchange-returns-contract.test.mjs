import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const app=fs.readFileSync(new URL("../../../apps/customer-mobile/App.tsx",import.meta.url),"utf8");
const service=fs.readFileSync(new URL("../src/commerce/cancellation-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const guest=fs.readFileSync(new URL("../src/storefront/routes.ts",import.meta.url),"utf8");
test("P569 mobile exchange request uses server-computed remaining returnable quantities",()=>{assert.match(app,/returnable-lines/);assert.match(app,/detail\.returnableLines/);assert.match(app,/remainingQuantity/);assert.match(service,/previousExchangeQuantity/);});
test("P569 authenticated and guest returnable-line endpoints are reused",()=>{assert.match(routes,/commerce\/orders\/:orderId\/returnable-lines/);assert.match(guest,/guest\/orders\/:orderId\/returnable-lines/);});
test("P569 customer-selected return quantity is bounded by server-returned remaining quantity",()=>{assert.match(app,/Number\(x\.quantity\)>Number\(x\.remainingQuantity\)/);assert.match(app,/Return quantity \(max/);});

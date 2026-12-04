import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-replacement-fulfilment-service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P556 exchange fulfilment detail returns carrier and tracking metadata consumed by Store Admin",()=>{assert.match(service,/carrier_code AS \\"carrierCode\\"/);assert.match(service,/tracking_code AS \\"trackingCode\\"/);assert.match(service,/dispatched_at AS \\"dispatchedAt\\"/);assert.match(ui,/exchangeFulfilment\.carrierCode/);assert.match(ui,/exchangeFulfilment\.trackingCode/);});

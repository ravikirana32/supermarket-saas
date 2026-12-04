import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const ui=fs.readFileSync(new URL("../../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
const service=fs.readFileSync(new URL("../src/commerce/exchange-replacement-fulfilment-service.ts",import.meta.url),"utf8");
test("P554 Store Admin exposes exchange return inspection and fulfilment operations",()=>{assert.match(ui,/Exchange replacement operations/);assert.match(ui,/inspect-return/);assert.match(ui,/complete-inspection/);});
test("P554 Store Admin supports restock/dispose, replacement issue and carrier booking",()=>{assert.match(ui,/Restock remaining/);assert.match(ui,/Dispose remaining/);assert.match(ui,/dispatch-replacement-fulfilment/);assert.match(ui,/create-replacement-carrier-shipment/);});
test("P554 fulfilment response includes carrier and tracking details",()=>{assert.match(service,/carrier_code AS "carrierCode"/);assert.match(service,/tracking_code AS "trackingCode"/);});
test("P554 repairs malformed payment-history state declaration",()=>{assert.doesNotMatch(ui,/useState<any\[\]>\(\[\]\);,\[accounting/);});

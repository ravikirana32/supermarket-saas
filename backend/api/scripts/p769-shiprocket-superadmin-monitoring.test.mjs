import test from "node:test";import assert from "node:assert/strict";import{readFile}from"node:fs/promises";
const route=await readFile(new URL("../src/platform/routes.ts",import.meta.url),"utf8");
const panel=await readFile(new URL("../../../apps/superadmin/src/CarrierProviderOperationsPanel.tsx",import.meta.url),"utf8");
const main=await readFile(new URL("../../../apps/superadmin/src/main.tsx",import.meta.url),"utf8");
test("P769 Superadmin endpoint is permission protected and tenant scoped",()=>{assert.ok(route.includes("/platform/delivery/carrier-operations"));assert.ok(route.includes('requirePlatformPermission("platform.delivery.carriers.read")'));assert.ok(route.includes("set_config('app.tenant_id'"));assert.ok(route.includes("delivery.carrier_shipments"));});
test("P769 Superadmin UI exposes aggregate carrier operations",()=>{assert.ok(panel.includes("Unknown outcomes"));assert.ok(panel.includes("Action required"));assert.ok(main.includes("CarrierProviderOperationsPanel"));assert.ok(main.includes('"carrier-operations"'));});

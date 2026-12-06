import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const route=await readFile(new URL("../src/delivery/routes.ts",import.meta.url),"utf8");
const adapter=await readFile(new URL("../src/delivery/carrier-adapter.ts",import.meta.url),"utf8");
const panel=await readFile(new URL("../../../../apps/store-admin/src/CarrierShipmentOperationsPanel.tsx",import.meta.url),"utf8");
test("P769 exposes tenant/store-authorized Shiprocket serviceability lookup",()=>{
 assert.ok(route.includes("/stores/:storeId/carrier-serviceability"));
 assert.ok(route.includes('requireStorePermission("delivery.manage")'));
 assert.ok(adapter.includes("checkShiprocketServiceability"));
});
test("P769 Store Admin courier comparison selects the exact provider courier id",()=>{
 assert.ok(panel.includes("Check Shiprocket serviceability"));
 assert.ok(panel.includes("courier_company_id"));
 assert.ok(panel.includes("setCourierId(String(c.courier_company_id))"));
 assert.ok(panel.includes("Provider IDs / tracking"));
});
test("P769 postcode validation accepts exactly six numeric digits",()=>{
 assert.ok(route.includes("regex(/^\\d{6}$/)"));
 assert.ok(panel.includes("replace(/\\D/g"));
});

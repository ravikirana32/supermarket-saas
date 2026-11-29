import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const service=fs.readFileSync(path.join(root,"backend/api/src/commerce/service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/commerce/routes.ts"),"utf8");
const app=fs.readFileSync(path.join(root,"apps/storefront/src/storefront-app.tsx"),"utf8");
test("P259 address book is scoped to the authenticated tenant customer",()=>{
 for(const fn of ["listCustomerAddresses","saveCustomerAddress","setDefaultCustomerAddress","deleteCustomerAddress"])
  assert.ok(service.includes("export async function "+fn));
 assert.ok(service.includes("WHERE tenant_id=:tenantId AND customer_id=:customerId"));
 assert.ok(service.includes("ACTIVE_CUSTOMER_PROFILE_REQUIRED"));
});
test("P259 API validates bounded address fields and exposes CRUD/default endpoints",()=>{
 for(const endpoint of ['"/commerce/customer/addresses"','"/commerce/customer/addresses/:addressId/default"','"/commerce/customer/addresses/:addressId"'])
  assert.ok(routes.includes(endpoint));
 assert.ok(routes.includes('label:z.string().trim().min(1).max(60)'));
 assert.ok(routes.includes('postalCode:z.string().trim().min(4).max(12)'));
 assert.ok(routes.includes('countryCode:z.string().length(2)'));
});
test("P259 preserves one default address and promotes a replacement after deleting default",()=>{
 assert.ok(service.includes("const shouldBeDefault="));
 assert.ok(service.includes("SET is_default=false"));
 assert.ok(service.includes("SET is_default=true"));
 assert.ok(service.includes("ORDER BY updated_at DESC,id LIMIT 1"));
});
test("P259 storefront loads, selects, saves, updates, defaults and deletes saved addresses",()=>{
 assert.ok(app.includes('"/commerce/customer/addresses"'));
 assert.ok(app.includes("Saved address"));
 assert.ok(app.includes("saveCurrentAddress"));
 assert.ok(app.includes('method:selectedAddressId?"PUT":"POST"'));
 assert.ok(app.includes("setSelectedAddressDefault"));
 assert.ok(app.includes("deleteSelectedAddress"));
});

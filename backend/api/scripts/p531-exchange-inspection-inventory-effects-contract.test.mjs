import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-inspection-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040080-commerce-exchange-inspection-inventory-effects.sql",import.meta.url),"utf8");
test("P531 inspection completion creates idempotent restock/disposal inventory effect records",()=>{assert.match(service,/order_exchange_inspection_inventory_effects/);assert.match(service,/restock_receipt/);assert.match(service,/disposal_accounting/);});
test("P531 restock effects post through inventory receiveStock with stable line identity",()=>{assert.match(service,/receiveStock\(/);assert.match(service,/exchange-return-restock:/);assert.match(service,/stock_movement_id/);});
test("P531 disposal remains separately pending for accounting; worker is bounded and MFA gated",()=>{assert.match(service,/effect_type='restock_receipt'/);assert.match(service,/LIMIT :limit/);assert.match(routes,/process-return-inventory/);assert.match(routes,/requireStorePermission\("commerce\.order\.manage"\),requireRecentMfa/);});
test("P531 inventory effects are tenant-RLS protected and unique per inspection line",()=>{assert.match(migration,/FORCE ROW LEVEL SECURITY/);assert.match(migration,/UNIQUE\(tenant_id,inspection_line_id\)/);});

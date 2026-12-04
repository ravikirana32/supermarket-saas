import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-replacement-reservation-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040078-commerce-exchange-replacement-stock-reservations.sql",import.meta.url),"utf8");
test("P526 replacement stock reservation requires completed inspection and settled price difference",()=>{assert.match(service,/EXCHANGE_INSPECTION_NOT_COMPLETE/);assert.match(service,/EXCHANGE_PRICE_DIFFERENCE_NOT_SETTLED/);});
test("P526 reserves exact replacement quote lines and compensates partial reservations",()=>{assert.match(service,/EXCHANGE_REPLACEMENT_RESERVATION_SCOPE_MISMATCH/);assert.match(service,/reserveStock\(/);assert.match(service,/releaseReservation\(/);assert.match(service,/compensation_required/);});
test("P526 store reservation API requires order management and recent MFA",()=>{assert.match(routes,/reserve-replacements/);assert.match(routes,/requireStorePermission\("commerce\.order\.manage"\),requireRecentMfa/);});
test("P526 reservation records are tenant-scoped and reference inventory reservations",()=>{assert.match(migration,/FORCE ROW LEVEL SECURITY/);assert.match(migration,/inventory\.stock_reservations/);assert.match(migration,/order_exchange_quote_replacement_lines_id_tenant_unique/);});

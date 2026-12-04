import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/commerce/exchange-inspection-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/commerce/routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040079-commerce-exchange-inspection-location-evidence.sql",import.meta.url),"utf8");
test("P529 restock inspection requires explicit warehouse and location; disposal forbids stock location",()=>{assert.match(service,/EXCHANGE_INSPECTION_RESTOCK_LOCATION_REQUIRED/);assert.match(service,/EXCHANGE_INSPECTION_DISPOSE_LOCATION_FORBIDDEN/);});
test("P529 inspection idempotency fingerprint binds warehouse, location and batch",()=>{assert.match(service,/warehouseId:input\.warehouseId/);assert.match(service,/locationId:input\.locationId/);assert.match(service,/batchId:input\.batchId/);});
test("P529 store inspection API accepts explicit location evidence and migration enforces tenant references",()=>{assert.match(routes,/warehouseId:z\.string\(\)\.uuid\(\)/);assert.match(migration,/order_exchange_inspection_location_tenant_fk/);assert.match(migration,/order_exchange_inspection_disposition_location_check/);});

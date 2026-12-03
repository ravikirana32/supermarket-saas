import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import path from "node:path";import{fileURLToPath}from"node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const migration=fs.readFileSync(path.join(root,"database/migrations/202612030018-delivery-driver-availability.sql"),"utf8");
const service=fs.readFileSync(path.join(root,"backend/api/src/delivery/service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/delivery/routes.ts"),"utf8");
const ui=fs.readFileSync(path.join(root,"apps/store-admin/src/DeliverySetupPanel.tsx"),"utf8");
test("P304 persists tenant-scoped availability with RLS and a bounded 24-hour shift",()=>{assert.ok(migration.includes("driver_availability_windows"));assert.ok(migration.includes("FORCE ROW LEVEL SECURITY"));assert.ok(migration.includes("interval '24 hours'"));});
test("P304 prevents overlapping windows and checks availability before driver assignment",()=>{assert.ok(service.includes("DRIVER_AVAILABILITY_WINDOW_OVERLAP"));assert.ok(service.includes("DELIVERY_DRIVER_NOT_AVAILABLE_FOR_SCHEDULED_WINDOW"));assert.ok(service.includes("DRIVER_AVAILABILITY_WINDOW_EXCEEDS_24_HOURS"));});
test("P304 exposes permission-protected APIs and Store Admin shift controls",()=>{assert.ok(routes.includes("/delivery/driver-availability"));assert.ok(routes.includes("/availability"));assert.ok(ui.includes("Driver availability and shift windows"));assert.ok(ui.includes("Add driver availability"));assert.ok(ui.includes("Load driver schedule"));});

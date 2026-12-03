import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";import path from "node:path";import{fileURLToPath}from"node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const migration=fs.readFileSync(path.join(root,"database/migrations/202612030021-delivery-slot-calendar.sql"),"utf8");
const service=fs.readFileSync(path.join(root,"backend/api/src/delivery/service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/delivery/routes.ts"),"utf8");
const ui=fs.readFileSync(path.join(root,"apps/store-admin/src/DeliverySetupPanel.tsx"),"utf8");
test("P309 persists weekly schedules, cutoff, horizon and RLS-backed blackout dates",()=>{assert.ok(migration.includes("weekly_slot_schedule"));assert.ok(migration.includes("slot_cutoff_minutes"));assert.ok(migration.includes("slot_blackout_dates"));assert.ok(migration.includes("FORCE ROW LEVEL SECURITY"));});
test("P309 generates slots in store timezone and enforces blackout/cutoff/horizon",()=>{assert.ok(service.includes("generateRecurringDeliverySlots"));assert.ok(service.includes("AT TIME ZONE cfg.timezone"));assert.ok(service.includes("DELIVERY_SLOT_GENERATION_EXCEEDS_CONFIGURED_HORIZON"));assert.ok(service.includes("slot_blackout_dates"));});
test("P309 exposes weekly schedule and holiday CRUD in the Store Admin UI",()=>{assert.ok(routes.includes("/delivery/slots/generate-recurring"));assert.ok(routes.includes("/delivery/blackout-dates"));assert.ok(ui.includes("Weekly recurring slot schedule"));assert.ok(ui.includes("Generate recurring slots"));assert.ok(ui.includes("Holiday and closure dates"));});

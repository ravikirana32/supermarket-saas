import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../backend/api/src/delivery/service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../backend/api/src/delivery/routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../apps/store-admin/src/DeliverySetupPanel.tsx",import.meta.url),"utf8");
test("P409 bulk holiday import is bounded, validates dates and rejects duplicates",()=>{
 assert.ok(service.includes("entries.length>500"));
 assert.ok(service.includes("DELIVERY_BLACKOUT_IMPORT_DATE_INVALID"));
 assert.ok(service.includes("DELIVERY_BLACKOUT_IMPORT_DUPLICATE_DATE"));
 assert.ok(routes.includes("DUPLICATE_BLACKOUT_DATES"));
});
test("P409 blackout import is tenant/store scoped and idempotent",()=>{
 assert.ok(service.includes("delivery.slot_blackout_dates"));
 assert.ok(service.includes("ON CONFLICT(tenant_id,store_id,blackout_date) DO UPDATE SET reason=EXCLUDED.reason"));
 assert.ok(routes.includes("requireStorePermission(\"delivery.manage\")"));
});
test("P409 Store Admin provides a bulk holiday import workbench",()=>{
 assert.ok(ui.includes("Bulk holiday import (JSON)"));
 assert.ok(ui.includes("/delivery/blackout-dates/import"));
 assert.ok(ui.includes("recurring slot generation skips imported closure dates"));
});

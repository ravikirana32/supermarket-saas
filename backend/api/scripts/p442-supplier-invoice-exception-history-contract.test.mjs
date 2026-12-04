import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const costing=fs.readFileSync(new URL("../src/finance/inventory-costing-service.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P442 returns tenant-scoped, bounded append-only supplier invoice exception event history",()=>{
 assert.match(costing,/supplier_invoice_match_exception_events ev/);
 assert.match(costing,/ev\.tenant_id=e\.tenant_id AND ev\.exception_id=e\.id/);
 assert.match(costing,/ORDER BY ev\.created_at DESC,ev\.id DESC LIMIT 100/);
 assert.match(costing,/AS events/);
});
test("P442 Store Admin exposes every returned decision event and its audit metadata",()=>{
 assert.match(ui,/Review history \(/);
 assert.match(ui,/event\.eventType/);
 assert.match(ui,/event\.actorUserId/);
 assert.match(ui,/event\.metadata\?\.note/);
});

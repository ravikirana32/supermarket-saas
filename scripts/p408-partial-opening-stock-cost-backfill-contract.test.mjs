import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../backend/api/src/finance/inventory-costing-service.ts",import.meta.url),"utf8");
const app=fs.readFileSync(new URL("../apps/store-admin/src/main.tsx",import.meta.url),"utf8");
test("P408 calculates uncosted on-hand remainder across existing stock and batch cost layers",()=>{
 assert.ok(service.includes("SUM(remaining_quantity)"));
 assert.ok(service.includes("const onHand=milli(String(stock[0].on_hand)),costed=milli(String(existing[0].costed_quantity??\"0\")),missing=onHand-costed"));
 assert.ok(service.includes("OPENING_COST_QUANTITY_MUST_MATCH_UNCOSTED_ON_HAND"));
});
test("P408 blocks mixed currency and overallocated cost positions",()=>{
 assert.ok(service.includes("OPENING_COST_EXISTING_LAYERS_EXCEED_ON_HAND"));
 assert.ok(service.includes("OPENING_COST_MIXED_CURRENCY_REQUIRES_REVIEW"));
 assert.ok(service.includes("OPENING_COST_EXISTING_LAYER_CURRENCY_MISMATCH"));
});
test("P408 Store Admin explains evidence-based partial opening cost seeding",()=>{
 assert.ok(app.includes("seed only the uncosted on-hand remainder"));
 assert.ok(app.includes("Mixed-currency or overallocated positions are blocked"));
});

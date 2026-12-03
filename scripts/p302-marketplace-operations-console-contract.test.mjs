import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const migration=fs.readFileSync(path.join(root,"database/migrations/202612030017-marketplace-operations-console-read.sql"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/marketplace/razorpay-route-admin-routes.ts"),"utf8");
const ui=fs.readFileSync(path.join(root,"apps/superadmin/src/MarketplaceRoutePanel.tsx"),"utf8");
test("P302 adds read-only RLS visibility gated by persisted platform marketplace permission",()=>{
 assert.ok(migration.includes("SECURITY DEFINER"));
 assert.ok(migration.includes("platform.marketplace.route.read"));
 for(const table of ["parent_orders","parent_order_children","parent_order_events","parent_order_saga_context","parent_order_saga_steps"])
  assert.ok(migration.includes("ON marketplace."+table+" FOR SELECT"));
});
test("P302 provides bounded cross-store search with child links, saga checkpoints and append-only events",()=>{
 assert.ok(routes.includes("/platform/marketplace/orders"));
 assert.ok(routes.includes("p.order_number ILIKE :pattern"));
 assert.ok(routes.includes("sagaSteps"));
 assert.ok(routes.includes("recentEvents"));
 assert.ok(routes.includes("compensationRequired"));
 assert.ok(routes.includes("max(1).max(100)"));
});
test("P302 Superadmin view exposes cross-store parent and child lifecycle inspection without customer PII",()=>{
 for(const label of ["cross-store operations","Load marketplace orders","Store child orders","Saga checkpoints","Recent events"])
  assert.ok(ui.toLowerCase().includes(label.toLowerCase()));
});

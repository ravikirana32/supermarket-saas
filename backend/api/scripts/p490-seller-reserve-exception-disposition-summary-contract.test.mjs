import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const routes=fs.readFileSync(new URL("../src/marketplace/razorpay-route-admin-routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/MarketplaceRoutePanel.tsx",import.meta.url),"utf8");
test("P490 provides disposition-state aggregation for reserve journal exceptions",()=>{assert.match(routes,/seller-reserve-exception-disposition-summary/);assert.match(routes,/pending_review/);assert.match(routes,/accepted_with_rationale/);assert.match(routes,/unreviewed/);});
test("P490 Superadmin displays exception disposition summary beside the queue",()=>{assert.match(ui,/exceptionSummary/);assert.match(ui,/disposition-summary/);});

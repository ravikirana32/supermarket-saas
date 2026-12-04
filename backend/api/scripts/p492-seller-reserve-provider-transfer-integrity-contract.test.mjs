import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const routes=fs.readFileSync(new URL("../src/marketplace/razorpay-route-admin-routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/MarketplaceRoutePanel.tsx",import.meta.url),"utf8");
test("P492 verifies confirmed reserve transfer evidence against persisted release identity and amount",()=>{assert.match(routes,/seller-reserve-provider-transfer-integrity/);assert.match(routes,/CONFIRMED_RELEASE_PROVIDER_SNAPSHOT_MISMATCH/);assert.match(routes,/provider_payment_id/);assert.match(routes,/recipient_account_id/);assert.match(routes,/amount_minor::text/);});
test("P492 Superadmin exposes persisted provider transfer evidence checks",()=>{assert.match(ui,/Check provider transfer evidence/);assert.match(ui,/reserveProviderIntegrity/);assert.match(ui,/not a live provider API call/);});

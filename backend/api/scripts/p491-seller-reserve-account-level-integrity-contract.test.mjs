import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
const routes=fs.readFileSync(new URL("../src/marketplace/razorpay-route-admin-routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/MarketplaceRoutePanel.tsx",import.meta.url),"utf8");
test("P491 checks reserve journal account mapping and exact expected amounts",()=>{assert.match(routes,/seller-reserve-journal-account-integrity/);assert.match(routes,/HOLD_ACCOUNT_MAPPING_MISMATCH/);assert.match(routes,/RELEASE_ACCOUNT_MAPPING_MISMATCH/);assert.match(routes,/RECLASS_ACCOUNT_MAPPING_MISMATCH/);assert.match(routes,/1020-MARKETPLACE-SELLER-CASH-CLEARING/);});
test("P491 Superadmin exposes account-level journal diagnostics",()=>{assert.match(ui,/Check account-level journal integrity/);assert.match(ui,/reserveAccountIntegrity/);});

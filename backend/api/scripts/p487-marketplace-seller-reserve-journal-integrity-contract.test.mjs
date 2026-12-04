import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const routes=fs.readFileSync(new URL("../src/marketplace/razorpay-route-admin-routes.ts",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/MarketplaceRoutePanel.tsx",import.meta.url),"utf8");
test("P487 exposes read-only permission-gated seller reserve journal integrity diagnostics",()=>{
 assert.match(routes,/seller-reserve-journal-integrity/);
 assert.match(routes,/requirePlatformPermission\("platform\.marketplace\.route\.read"\)/);
 assert.match(routes,/HOLD_JOURNAL_MISSING/);
 assert.match(routes,/RELEASE_JOURNAL_UNBALANCED/);
 assert.match(routes,/CASH_CLEARING_RECLASS_MISSING/);
 assert.match(routes,/j\.tenant_id=r\.tenant_id/);
});
test("P487 Superadmin provides a read-only integrity review surface",()=>{
 assert.match(ui,/seller-reserve-journal-integrity/);
 assert.match(ui,/Check reserve journal integrity/);
 assert.match(ui,/does not repair or post accounting entries/);
});

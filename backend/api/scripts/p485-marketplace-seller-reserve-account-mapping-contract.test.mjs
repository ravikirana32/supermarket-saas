import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/marketplace/razorpay-route-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/marketplace/razorpay-route-admin-routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../database/migrations/202612040066-marketplace-seller-reserve-accounting-journals.sql",import.meta.url),"utf8");
test("P485 preserves the dedicated marketplace seller cash-clearing account",()=>{
 assert.match(service,/1020-MARKETPLACE-SELLER-CASH-CLEARING/);
 assert.doesNotMatch(service,/accountCode:"1010-PAYMENT-CLEARING"/);
 assert.match(migration,/'1020-MARKETPLACE-SELLER-CASH-CLEARING'/);
});
test("P485 binds reserve journal references to the same tenant as the reserve",()=>{
 assert.match(routes,/hold_j\.tenant_id=r\.tenant_id/);
 assert.match(routes,/release_j\.tenant_id=r\.tenant_id/);
 assert.match(routes,/er\.tenant_id=e\.tenant_id/);
});
test("P485 exposes bounded tenant-correlated journal exceptions to authorized platform readers",()=>{
 assert.match(routes,/requirePlatformPermission\("platform\.marketplace\.route\.read"\)/);
 assert.match(routes,/marketplace\.seller_reserve_journal_exceptions/);
 assert.match(routes,/r\.tenant_id=e\.tenant_id/);
 assert.match(routes,/ORDER BY e\.created_at DESC,e\.id LIMIT 100/);
 assert.match(routes,/accountingExceptions/);
});

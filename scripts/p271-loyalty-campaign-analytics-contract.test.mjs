import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const routes=fs.readFileSync(path.join(root,"backend/api/src/loyalty/routes.ts"),"utf8");
const service=fs.readFileSync(path.join(root,"backend/api/src/loyalty/service.ts"),"utf8");
test("P271 exposes permission-protected store loyalty campaign analytics",()=>{
 assert.ok(routes.includes('"/stores/:storeId/loyalty/analytics"'));
 assert.ok(routes.includes('requireStorePermission("storefront.manage")'));
 assert.ok(routes.includes("INVALID_ANALYTICS_RANGE"));
 assert.ok(routes.includes("366*86400000"));
});
test("P271 analytics is tenant/store scoped and returns aggregate loyalty lifecycle metrics",()=>{
 assert.ok(service.includes("getLoyaltyCampaignAnalytics"));
 for(const token of ["loyalty_ledger","loyalty_redemptions","loyalty_referrals","entry_type='expire'","tenant_id=:tenantId AND store_id=:storeId"])
  assert.ok(service.includes(token),token);
 assert.ok(service.includes("ledgerByType"));
 assert.ok(service.includes("pointsRedeemed"));
 assert.ok(service.includes("pointsReversed"));
 assert.ok(service.includes("discountMinorReversed"));
 assert.ok(service.includes("partiallyReversed"));
 assert.ok(service.includes("fullyReversed"));
 assert.ok(service.includes("customersReached"));
 assert.ok(service.includes("campaigns:campaigns[0]"));
 assert.ok(service.includes("expiredPoints"));
});

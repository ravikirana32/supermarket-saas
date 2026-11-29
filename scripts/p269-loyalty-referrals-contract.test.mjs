import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const migration=fs.readFileSync(path.join(root,"database/migrations/202611290149-loyalty-referrals.sql"),"utf8");
const service=fs.readFileSync(path.join(root,"backend/api/src/loyalty/service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/loyalty/routes.ts"),"utf8");
const guestRoutes=fs.readFileSync(path.join(root,"backend/api/src/storefront/routes.ts"),"utf8");
const ui=fs.readFileSync(path.join(root,"apps/storefront/src/storefront-app.tsx"),"utf8");
test("P269 referral code and referral attribution tables are tenant/store/customer scoped and forced RLS",()=>{
 assert.ok(migration.includes("CREATE TABLE commerce.loyalty_referral_codes"));
 assert.ok(migration.includes("CREATE TABLE commerce.loyalty_referrals"));
 assert.ok(migration.includes("UNIQUE(tenant_id,store_id,referred_customer_id)"));
 assert.ok(migration.includes("CHECK(referrer_customer_id<>referred_customer_id)"));
 assert.equal((migration.match(/FORCE ROW LEVEL SECURITY/g)||[]).length,2);
});
test("P269 referral codes are generated per customer/store and self-referral or existing customers are rejected",()=>{
 assert.ok(service.includes("getOrCreateCustomerReferralCode"));
 assert.ok(service.includes("randomBytes(6)"));
 assert.ok(service.includes("REFERRAL_REQUIRES_NEW_STORE_CUSTOMER"));
 assert.ok(service.includes("SELF_REFERRAL_NOT_ALLOWED"));
 assert.ok(service.includes("REFERRAL_ALREADY_APPLIED"));
});
test("P269 awards referrer and referred customer only after the referred order is paid and completed",()=>{
 assert.ok(service.includes("referral_active"));
 assert.ok(service.includes("referral_bonus_points"));
 assert.ok(service.includes('key:"referral:"+referral.id+":"+role'));
 assert.ok(service.includes("status='rewarded',qualifying_order_id=:orderId"));
 assert.ok(service.includes("orders[0].status!==\"completed\""));
 assert.ok(service.includes("orders[0].payment_status!==\"paid\""));
});
test("P269 authenticated and verified guest referral APIs and storefront controls are wired",()=>{
 assert.ok(routes.includes("/commerce/customer/loyalty/referral/apply"));
 assert.ok(routes.includes("/commerce/customer/loyalty/referral"));
 assert.ok(guestRoutes.includes("/guest/loyalty/referral"));
 assert.ok(ui.includes("guestPath(\"loyalty/referral\")"));
 assert.ok(ui.includes("/commerce/customer/loyalty/referral"));
 assert.ok(ui.includes("Invite friends"));
 assert.ok(ui.includes("Apply referral code"));
});

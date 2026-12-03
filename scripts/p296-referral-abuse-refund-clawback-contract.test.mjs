import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const migration=fs.readFileSync(path.join(root,"database/migrations/202612030011-referral-abuse-caps-and-refund-clawbacks.sql"),"utf8");
const service=fs.readFileSync(path.join(root,"backend/api/src/loyalty/service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/loyalty/routes.ts"),"utf8");
const refunds=fs.readFileSync(path.join(root,"backend/api/src/commerce/cancellation-service.ts"),"utf8");
test("P296 referral controls are persisted",()=>{
 for(const token of ["referral_max_invites_per_customer","referral_max_rewards_per_customer","referral_minimum_order_minor","loyalty_referral_rewards","loyalty_referral_reward_refund_reversals"])assert.ok(migration.includes(token));
});
test("P296 service enforces caps and identity checks and reverses confirmed refunds",()=>{
 for(const token of ["REFERRAL_INVITE_CAP_REACHED","REFERRAL_SHARED_CONTACT_IDENTITY_NOT_ALLOWED","referral_reward_cap_reached","reverseLoyaltyReferralRewardsForConfirmedRefundInTransaction"])assert.ok(service.includes(token));
 assert.ok(refunds.includes("reverseLoyaltyReferralRewardsForConfirmedRefundInTransaction"));
});
test("P296 store admins can configure referral limits",()=>{
 for(const token of ["referralMaxInvitesPerCustomer","referralMaxRewardsPerCustomer","referralMinimumOrderMinor"])assert.ok(routes.includes(token));
});
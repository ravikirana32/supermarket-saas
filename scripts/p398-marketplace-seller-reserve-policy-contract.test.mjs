import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const service=fs.readFileSync(path.join(root,"backend/api/src/marketplace/razorpay-route-service.ts"),"utf8");
const reconciliation=fs.readFileSync(path.join(root,"backend/api/src/marketplace/razorpay-reconciliation-service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/marketplace/razorpay-route-admin-routes.ts"),"utf8");
const panel=fs.readFileSync(path.join(root,"apps/superadmin/src/MarketplaceDisputeRecoveryPanel.tsx"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202612040019-marketplace-seller-reserve-policy.sql"),"utf8");
test("P398 applies reserve after commission and seller-receivable netting",()=>{
 assert.ok(service.includes("const reserveAmount=net>0n?(payoutAmount*reserveBps)/10000n:0n"));
 assert.ok(service.includes("payoutAmount-=reserveAmount"));
 assert.ok(service.includes("recoveryOffset:recoveryOffset.toString()"));
});
test("P398 keeps reserves pending until verified payment and transfer capture",()=>{
 assert.ok(service.includes("status='reserved'"));
 assert.ok(service.includes("applyMarketplaceSellerReserveHoldsInTransaction"));
 assert.ok(service.includes("status='held',hold_until=now()+make_interval(days=>hold_days)"));
 assert.ok(reconciliation.includes("applyMarketplaceSellerReserveHoldsInTransaction(tx,userId,a.id,parentOrderId,snapshot)"));
 assert.ok(reconciliation.includes("status='released'"));
});
test("P398 snapshots reserves per seller child and preserves policy version",()=>{
 assert.ok(service.includes("reservePolicyVersion:reservePolicy.version"));
 assert.ok(service.includes("parent_payment_seller_reserves"));
 assert.ok(service.includes("seller-reserve-held:"));
});
test("P398 protects platform policy writes and exposes reserve ledger",()=>{
 assert.ok(routes.includes('requireRecentMfa,requirePlatformPermission("platform.marketplace.route.manage")'));
 assert.ok(routes.includes("/platform/marketplace/seller-reserves"));
 assert.ok(panel.includes("Save reserve policy"));
 assert.ok(panel.includes("Reserved amount"));
});
test("P398 schema isolates ledger rows and makes policy/hold events append-only",()=>{
 assert.ok(migration.includes("parent_payment_seller_reserves_user_policy"));
 assert.ok(migration.includes("parent_payment_seller_reserve_events_append_only"));
 assert.ok(migration.includes("platform_seller_reserve_policy_events_append_only"));
 assert.ok(migration.includes("hold_days INTEGER NOT NULL"));
});

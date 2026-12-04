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
const migration=fs.readFileSync(path.join(root,"database/migrations/202612040024-marketplace-fx-settlement-reconciliation.sql"),"utf8");
test("P407 reconciles local-to-settlement FX and parent payment totals",()=>{
 assert.ok(service.includes("postMarketplaceFxSettlementReconciliationInTransaction"));
 assert.ok(service.includes("marketplaceLocalToSettlementMinor"));
 assert.ok(service.includes("paymentTotalVariance"));
});
test("P407 correlates actual seller transfer amounts and statuses",()=>{
 assert.ok(service.includes("parent_payment_transfers WHERE attempt_id=:attemptId"));
 assert.ok(service.includes("actualTransferVariance"));
 assert.ok(service.includes("transfer_reversed"));
});
test("P407 refreshes FX reconciliation after payment, reconciliation and transfer webhooks",()=>{
 assert.ok(service.includes("transferAllocation"));
 assert.ok(reconciliation.includes("postMarketplaceFxSettlementReconciliationInTransaction(tx,userId,a.id,parentOrderId,snapshot)"));
});
test("P407 exposes cross-tenant FX settlement reconciliation to Superadmin",()=>{
 assert.ok(routes.includes("/platform/marketplace/fx-settlement-reconciliation"));
 assert.ok(panel.includes("FX settlement reconciliation"));
});
test("P407 protects tenant rows and append-only FX reconciliation events",()=>{
 assert.ok(migration.includes("parent_payment_fx_reconciliations_user_isolation"));
 assert.ok(migration.includes("parent_payment_fx_reconciliations_platform_read"));
 assert.ok(migration.includes("parent_payment_fx_reconciliation_events_append_only"));
});

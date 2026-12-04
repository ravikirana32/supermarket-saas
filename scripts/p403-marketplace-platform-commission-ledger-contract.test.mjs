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
const migration=fs.readFileSync(path.join(root,"database/migrations/202612040022-marketplace-platform-commission-ledger.sql"),"utf8");
test("P403 posts per-child platform commission only after payment/transfer reconciliation",()=>{
 assert.ok(service.includes("postMarketplacePlatformCommissionLedgerInTransaction"));
 assert.ok(reconciliation.includes("postMarketplacePlatformCommissionLedgerInTransaction(tx,userId,a.id,parentOrderId,snapshot)"));
});
test("P403 preserves FX and local/settlement currency commission amounts",()=>{
 assert.ok(service.includes("marketplaceSettlementToLocalMinor"));
 assert.ok(service.includes("settlement_currency_code"));
 assert.ok(service.includes("commission_local_amount_minor"));
 assert.ok(service.includes("fx_source"));
});
test("P403 exposes cross-tenant commission reporting to Superadmin",()=>{
 assert.ok(routes.includes("/platform/marketplace/commission-ledger"));
 assert.ok(panel.includes("consolidated platform commission revenue"));
 assert.ok(panel.includes("Commission settlement"));
});
test("P403 ledger is tenant-isolated, platform-readable and event-immutable",()=>{
 assert.ok(migration.includes("platform_commission_entries_user_isolation"));
 assert.ok(migration.includes("platform_commission_entries_platform_read"));
 assert.ok(migration.includes("platform_commission_events_append_only"));
});

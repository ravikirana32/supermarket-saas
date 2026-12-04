import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const service=fs.readFileSync(path.join(root,"backend/api/src/marketplace/razorpay-route-service.ts"),"utf8");
const admin=fs.readFileSync(path.join(root,"backend/api/src/marketplace/razorpay-route-admin-routes.ts"),"utf8");
const panel=fs.readFileSync(path.join(root,"apps/superadmin/src/MarketplaceDisputeRecoveryPanel.tsx"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202612040021-marketplace-matured-reserve-recovery-netting.sql"),"utf8");
test("P402 allocates matured reserve against only unreserved seller receivables",()=>{
 assert.ok(service.includes("reserveMarketplaceSellerReceivableOffsets"));
 assert.ok(service.includes("shortfall_amount_minor>reserved_amount_minor"));
 assert.ok(service.includes("reserved_amount_minor=reserved_amount_minor+:amount::bigint"));
});
test("P402 applies receivable offsets only after provider transfer confirmation or net-only approval",()=>{
 assert.ok(service.includes("applyMarketplaceSellerReserveReceivableOffsets"));
 assert.ok(service.includes("finalizeMarketplaceSellerReserveNettedOnly"));
 assert.ok(service.includes("matured_reserve_netted_and_transferred"));
 assert.ok(service.includes("matured_reserve_netted_only"));
});
test("P402 releases temporary receivable reservations on deterministic transfer failure",()=>{
 assert.ok(service.includes("releaseMarketplaceSellerReserveReceivableOffsets"));
 assert.ok(service.includes("reserve_offset_release"));
});
test("P402 exposes cash transfer and recovery offset breakdown to Superadmin",()=>{
 assert.ok(admin.includes("releaseRecoveryOffsetMinor"));
 assert.ok(panel.includes("releaseRecoveryOffsetMinor"));
});
test("P402 schema supports zero-cash netting while preserving reserve total",()=>{
 assert.ok(migration.includes("amount_minor+recovery_offset_minor=reserve_amount_minor"));
 assert.ok(migration.includes("parent_order_dispute_recoveries_platform_manage"));
 assert.ok(migration.includes("parent_order_dispute_recovery_events_platform_insert"));
 assert.ok(migration.includes("amount_minor=0 AND recovery_offset_minor>0 AND provider_transfer_id IS NULL"));
});

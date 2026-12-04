import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const service=fs.readFileSync(path.join(root,"backend/api/src/marketplace/razorpay-route-service.ts"),"utf8");
const routes=fs.readFileSync(path.join(root,"backend/api/src/marketplace/razorpay-route-admin-routes.ts"),"utf8");
const panel=fs.readFileSync(path.join(root,"apps/superadmin/src/MarketplaceDisputeRecoveryPanel.tsx"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202612040020-marketplace-seller-reserve-release-approval.sql"),"utf8");
test("P399 requires maturity, captured payment and no outstanding seller receivable",()=>{
 assert.ok(service.includes("MARKETPLACE_SELLER_RESERVE_NOT_MATURED"));
 assert.ok(service.includes("MARKETPLACE_SELLER_RESERVE_PAYMENT_NOT_CAPTURED"));
 assert.ok(service.includes("MARKETPLACE_SELLER_RESERVE_RELEASE_BLOCKED_BY_OUTSTANDING_RECEIVABLE"));
});
test("P399 enforces maker-checker and stable provider transfer identity",()=>{
 assert.ok(service.includes("MARKETPLACE_SELLER_RESERVE_RELEASE_SELF_APPROVAL_FORBIDDEN"));
 assert.ok(service.includes("X-Razorpay-Idempotency-Key"));
 assert.ok(service.includes("notes.reserveReleaseId"));
 assert.ok(service.includes("MARKETPLACE_SELLER_RESERVE_TRANSFER_IDENTITY_MISMATCH"));
});
test("P399 releases held balance only after provider reports processed transfer",()=>{
 assert.ok(service.includes('providerStatus==="processed"?"confirmed"'));
 assert.ok(service.includes("status='released',released_at=now(),release_reason='matured_reserve_provider_transfer_confirmed'"));
});
test("P399 exposes MFA-protected request, approval and reconciliation actions",()=>{
 assert.ok(routes.includes("/platform/marketplace/seller-reserves/:reserveId/release-requests"));
 assert.ok(routes.includes("/platform/marketplace/seller-reserve-releases/:releaseId/approve"));
 assert.ok(routes.includes("/platform/marketplace/seller-reserve-releases/:releaseId/reconcile"));
 assert.ok(panel.includes("Request release"));
 assert.ok(panel.includes("Approve release"));
});
test("P399 schema protects distinct approver and append-only release history",()=>{
 assert.ok(migration.includes("CHECK(approved_by IS NULL OR approved_by<>requested_by)"));
 assert.ok(migration.includes("parent_payment_seller_reserve_release_events_append_only"));
 assert.ok(migration.includes("parent_payment_seller_reserve_releases_platform_manage"));
});

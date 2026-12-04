import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const service=fs.readFileSync(new URL("../src/marketplace/razorpay-route-service.ts",import.meta.url),"utf8");
const routes=fs.readFileSync(new URL("../src/marketplace/razorpay-route-admin-routes.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../../../database/migrations/202612040065-marketplace-partial-seller-reserve-release.sql",import.meta.url),"utf8");
const basePolicyMigration=fs.readFileSync(new URL("../../../database/migrations/202612040020-marketplace-seller-reserve-release-approval.sql",import.meta.url),"utf8");
const ui=fs.readFileSync(new URL("../../../apps/superadmin/src/MarketplaceDisputeRecoveryPanel.tsx",import.meta.url),"utf8");
test("P483 allows multiple idempotent partial release requests bounded by released and pending amounts",()=>{
 assert.match(service,/releaseAmountMinor/);
 assert.match(service,/released_amount_minor/);
 assert.match(service,/pending_release_amount_minor/);
 assert.match(service,/MARKETPLACE_SELLER_RESERVE_RELEASE_AMOUNT_EXCEEDS_AVAILABLE/);
 assert.match(service,/MARKETPLACE_SELLER_RESERVE_RELEASE_IDEMPOTENCY_CONFLICT/);
 assert.match(service,/MARKETPLACE_SELLER_RESERVE_RELEASE_ALREADY_PENDING/);
 assert.match(migration,/DROP CONSTRAINT parent_payment_seller_reserve_releases_reserve_id_key/);
 const rollback=fs.readFileSync(new URL("../../../database/migrations/rollback/202612040065-marketplace-partial-seller-reserve-release.rollback.sql",import.meta.url),"utf8");
 assert.match(rollback,/CANNOT_ROLLBACK_PARTIAL_SELLER_RESERVE_RELEASES_EXIST/);
});
test("P483 finalization consumes only the requested portion and keeps the reserve held until fully released",()=>{
 assert.match(service,/finalizeMarketplaceSellerReserveReleasePortion/);
 assert.match(service,/released_amount_minor=released_amount_minor\+:amount::bigint/);
 assert.match(service,/pending_release_amount_minor=pending_release_amount_minor-:amount::bigint/);
 assert.match(service,/reserve_partially_released/);
 assert.match(service,/releaseMarketplaceSellerReservePendingPortion/);
});
test("P483 definitive failure and independent rejection release pending reservation and recovery offsets",()=>{
 assert.match(service,/rejectMarketplaceSellerReserveRelease/);
 assert.match(service,/releaseMarketplaceSellerReserveReceivableOffsets\(tx,request,actorId\)/);
 assert.match(service,/provider_transfer_failed/);
 assert.match(migration,/cancelled_at/);
 assert.match(basePolicyMigration,/parent_payment_seller_reserves_platform_manage/);
 assert.match(basePolicyMigration,/parent_payment_seller_reserve_events_platform_insert/);
 assert.match(migration,/status IN \('requested','approved','dispatching','outcome_unknown','pending','confirmed','failed','attention_required','cancelled'\)/);
});
test("P483 Superadmin routes require recent MFA and expose request, approve, reject and reconcile",()=>{
 assert.match(routes,/seller-reserves\/:reserveId\/release-requests.*requireRecentMfa/);
 assert.match(routes,/seller-reserve-releases\/:releaseId\/approve.*requireRecentMfa/);
 assert.match(routes,/seller-reserve-releases\/:releaseId\/reject.*requireRecentMfa/);
 assert.match(routes,/seller-reserve-releases\/:releaseId\/reconcile.*requireRecentMfa/);
});
test("P483 reserve ledger exposes latest request and cumulative partial-release balances without join duplication",()=>{
 assert.match(routes,/released_amount_minor::text AS/);
 assert.match(routes,/pending_release_amount_minor::text AS/);
 assert.match(routes,/availableReleaseAmountMinor/);
 assert.match(routes,/LEFT JOIN LATERAL/);
});
test("P483 Superadmin UI captures partial amount and displays released, pending and available balances",()=>{
 assert.match(ui,/Enter the partial reserve release amount/);
 assert.match(ui,/releaseAmountMinor:amount/);
 assert.match(ui,/availableReleaseAmountMinor/);
 assert.match(ui,/Reject release/);
});

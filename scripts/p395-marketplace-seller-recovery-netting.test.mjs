import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const route=fs.readFileSync(new URL("../backend/api/src/marketplace/razorpay-route-service.ts",import.meta.url),"utf8");
const migration=fs.readFileSync(new URL("../database/migrations/202612040016-marketplace-seller-recovery-payout-netting.sql",import.meta.url),"utf8");
test("P395 reserves receivables before computing future seller transfer amounts",()=>{assert.match(route,/reserved_amount_minor=reserved_amount_minor\+:offset/);assert.match(route,/future_payout_reserved/);assert.match(route,/shortfall_amount_minor>reserved_amount_minor/);});
test("P395 sends the reduced amount and records recovery offset in transfer rows",()=>{assert.match(route,/recoveryOffsetMinor:t\.recoveryOffset/);assert.match(route,/recovery_offset_minor/);assert.match(migration,/ADD COLUMN recovery_offset_minor/);});
test("P395 applies offsets only after successful payment capture reconciliation",()=>{assert.match(route,/if\(!mismatch\)await applyMarketplaceSellerRecoveryOffsetsInTransaction/);assert.match(route,/future-payout-applied:/);assert.match(route,/MARKETPLACE_SELLER_RECOVERY_CAPTURE_FINALIZATION_CONFLICT/);});
test("P395 preserves reservations and indexes remaining seller receivables",()=>{assert.match(migration,/reserved_amount_minor<=shortfall_amount_minor/);assert.match(migration,/parent_dispute_seller_receivable_payout_idx/);assert.match(route,/GREATEST\(:amount::bigint,reserved_amount_minor\)/);});

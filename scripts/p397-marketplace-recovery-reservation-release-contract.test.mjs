import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const service=fs.readFileSync(path.join(root,"backend/api/src/marketplace/razorpay-reconciliation-service.ts"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202612040018-marketplace-recovery-reservation-release.sql"),"utf8");
test("P397 requires two provider absence checks separated by 24 hours",()=>{
 assert.match(service,/created_at<=now\(\)-interval '24 hours'/);
 assert.match(service,/last_provider_lookup_miss_at<=now\(\)-interval '24 hours'/);
 assert.match(service,/lookupMissCount<2/);
});
test("P397 releases only reserved allocations and preserves append-only evidence",()=>{
 assert.match(service,/status='released'/);
 assert.match(service,/reserved_amount_minor=reserved_amount_minor-:amount::bigint/);
 assert.match(service,/event_type,'reservation_released'/);
 assert.match(service,/PROVIDER_ORDER_NOT_FOUND_AFTER_REPEATED_LOOKUP/);
});
test("P397 does not release known or captured provider attempts",()=>{
 assert.match(service,/!\["creating","outcome_unknown"\]\.includes/);
 assert.match(service,/attempt\.provider_order_id\|\|attempt\.provider_payment_id/);
 assert.match(service,/provider_order_id IS NULL AND provider_payment_id IS NULL/);
 assert.match(service,/list\\.items\\.length>=100/);
});
test("P397 migration persists lookup history and recovery release timestamp",()=>{
 assert.match(migration,/provider_lookup_miss_count INTEGER/);
 assert.match(migration,/last_provider_lookup_miss_at TIMESTAMPTZ/);
 assert.match(migration,/recovery_reservations_released_at TIMESTAMPTZ/);
});

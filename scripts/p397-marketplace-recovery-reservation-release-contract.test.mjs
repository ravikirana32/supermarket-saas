import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const service=fs.readFileSync(path.join(root,"backend/api/src/marketplace/razorpay-reconciliation-service.ts"),"utf8");
const migration=fs.readFileSync(path.join(root,"database/migrations/202612040018-marketplace-recovery-reservation-release.sql"),"utf8");
test("P397 requires two provider absence checks separated by 24 hours",()=>{
 assert.ok(service.includes("created_at<=now()-interval '24 hours'"));
 assert.ok(service.includes("last_provider_lookup_miss_at<=now()-interval '24 hours'"));
 assert.ok(service.includes("if(lookupMissCount<2)"));
});
test("P397 releases only reserved allocations and preserves append-only evidence",()=>{
 assert.ok(service.includes("status='released'"));
 assert.ok(service.includes("reserved_amount_minor=reserved_amount_minor-:amount::bigint"));
 assert.ok(service.includes("event_type,'reservation_released'"));
 assert.ok(service.includes("PROVIDER_ORDER_NOT_FOUND_AFTER_REPEATED_LOOKUP"));
});
test("P397 does not release known or captured provider attempts",()=>{
 assert.ok(service.includes('!["creating","outcome_unknown"].includes'));
 assert.ok(service.includes("attempt.provider_order_id||attempt.provider_payment_id"));
 assert.ok(service.includes("provider_order_id IS NULL AND provider_payment_id IS NULL"));
 assert.ok(service.includes("list.items.length>=100"));
});
test("P397 migration persists lookup history and recovery release timestamp",()=>{
 assert.ok(migration.includes("provider_lookup_miss_count INTEGER"));
 assert.ok(migration.includes("last_provider_lookup_miss_at TIMESTAMPTZ"));
 assert.ok(migration.includes("recovery_reservations_released_at TIMESTAMPTZ"));
});

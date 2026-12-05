import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const migration=await readFile(new URL("../../../database/migrations/202612050107-commerce-dispute-evidence-manual-review-integrity.sql",import.meta.url),"utf8");
const rollback=await readFile(new URL("../../../database/migrations/rollback/202612050107-commerce-dispute-evidence-manual-review-integrity.rollback.sql",import.meta.url),"utf8");
test("P723 preserves append-only actor attribution and paired idempotency identity",()=>{
 assert.match(migration,/ON DELETE RESTRICT/);
 assert.match(migration,/order_dispute_evidence_manual_review_idempotency_pair_ck/);
 assert.match(migration,/idempotency_key IS NULL AND request_fingerprint IS NULL/);
 assert.match(rollback,/ON DELETE SET NULL/);
 assert.match(rollback,/DROP CONSTRAINT IF EXISTS order_dispute_evidence_manual_review_idempotency_pair_ck/);
});

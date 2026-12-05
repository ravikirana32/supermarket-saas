BEGIN;
DROP INDEX IF EXISTS commerce.order_dispute_evidence_manual_review_idempotency_idx;
ALTER TABLE commerce.order_dispute_evidence_manual_reviews
 DROP CONSTRAINT IF EXISTS order_dispute_evidence_manual_review_fingerprint_ck,
 DROP COLUMN IF EXISTS request_fingerprint,
 DROP COLUMN IF EXISTS idempotency_key;
COMMIT;

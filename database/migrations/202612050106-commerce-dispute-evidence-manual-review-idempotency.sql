BEGIN;
ALTER TABLE commerce.order_dispute_evidence_manual_reviews
 ADD COLUMN idempotency_key VARCHAR(120),
 ADD COLUMN request_fingerprint CHAR(64);
ALTER TABLE commerce.order_dispute_evidence_manual_reviews
 ADD CONSTRAINT order_dispute_evidence_manual_review_fingerprint_ck
 CHECK(request_fingerprint IS NULL OR request_fingerprint ~ '^[0-9a-f]{64}$');
CREATE UNIQUE INDEX order_dispute_evidence_manual_review_idempotency_idx
 ON commerce.order_dispute_evidence_manual_reviews(tenant_id,submission_id,idempotency_key)
 WHERE idempotency_key IS NOT NULL;
COMMIT;

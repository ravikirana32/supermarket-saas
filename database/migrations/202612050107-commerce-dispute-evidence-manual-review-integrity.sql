BEGIN;
-- Append-only review history must not be rewritten by an identity-user deletion.
ALTER TABLE commerce.order_dispute_evidence_manual_reviews
 DROP CONSTRAINT IF EXISTS order_dispute_evidence_manual_reviews_actor_user_id_fkey;
ALTER TABLE commerce.order_dispute_evidence_manual_reviews
 ADD CONSTRAINT order_dispute_evidence_manual_reviews_actor_user_id_fkey
 FOREIGN KEY(actor_user_id) REFERENCES identity.users(id) ON DELETE RESTRICT;
ALTER TABLE commerce.order_dispute_evidence_manual_reviews
 ADD CONSTRAINT order_dispute_evidence_manual_review_idempotency_pair_ck
 CHECK((idempotency_key IS NULL AND request_fingerprint IS NULL) OR
       (idempotency_key IS NOT NULL AND request_fingerprint IS NOT NULL));
COMMIT;

BEGIN;
-- A failed Razorpay checkout attempt must not permanently prevent the customer from retrying.
ALTER TABLE marketplace.parent_payment_attempts
 DROP CONSTRAINT IF EXISTS parent_payment_attempts_parent_order_id_key;
CREATE UNIQUE INDEX marketplace_parent_payment_one_active_attempt_idx
 ON marketplace.parent_payment_attempts(parent_order_id)
 WHERE status IN ('creating','created','outcome_unknown','captured');
CREATE INDEX marketplace_parent_payment_attempt_history_idx
 ON marketplace.parent_payment_attempts(parent_order_id,created_at DESC);
COMMIT;

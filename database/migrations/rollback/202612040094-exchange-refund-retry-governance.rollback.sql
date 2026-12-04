BEGIN;
DROP INDEX IF EXISTS commerce.order_exchange_refund_retry_due_idx;
ALTER TABLE commerce.order_exchange_settlement_refunds
 DROP COLUMN retry_policy_version,DROP COLUMN last_attempt_at,DROP COLUMN next_attempt_at;
COMMIT;
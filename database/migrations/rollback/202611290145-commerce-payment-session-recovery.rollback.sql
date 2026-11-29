BEGIN;
DROP INDEX IF EXISTS commerce.commerce_orders_pending_online_expiry_idx;
DROP TABLE IF EXISTS commerce.order_payment_session_attempts;
ALTER TABLE commerce.order_payments
 DROP COLUMN IF EXISTS session_last_error_code,
 DROP COLUMN IF EXISTS session_retry_after,
 DROP COLUMN IF EXISTS session_request_started_at,
 DROP COLUMN IF EXISTS session_attempt;
COMMIT;

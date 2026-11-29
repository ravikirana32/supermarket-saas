BEGIN;
DROP INDEX IF EXISTS commerce.commerce_order_payment_session_expiry_idx;
DROP INDEX IF EXISTS commerce.commerce_order_payment_provider_session_uq;
ALTER TABLE commerce.order_payments
 DROP COLUMN IF EXISTS session_created_at,
 DROP COLUMN IF EXISTS session_expires_at,
 DROP COLUMN IF EXISTS checkout_url,
 DROP COLUMN IF EXISTS provider_session_id;
COMMIT;

BEGIN;
DROP TABLE IF EXISTS platform.subscription_payment_session_attempts;
DROP INDEX IF EXISTS platform.subscription_payment_session_expiry_idx;
DROP INDEX IF EXISTS platform.subscription_payment_provider_session_uq;
ALTER TABLE platform.subscription_payment_attempts DROP COLUMN IF EXISTS session_last_error_code,DROP COLUMN IF EXISTS session_retry_after,
 DROP COLUMN IF EXISTS session_request_started_at,DROP COLUMN IF EXISTS session_attempt,DROP COLUMN IF EXISTS session_created_at,
 DROP COLUMN IF EXISTS session_expires_at,DROP COLUMN IF EXISTS checkout_url,DROP COLUMN IF EXISTS provider_session_id;
COMMIT;
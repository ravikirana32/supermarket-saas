BEGIN;
DROP INDEX IF EXISTS platform.subscription_payment_attempt_failure_idx;
ALTER TABLE platform.subscription_payment_attempts
  DROP COLUMN IF EXISTS last_payload_hash,
  DROP COLUMN IF EXISTS last_provider_event_id,
  DROP COLUMN IF EXISTS failed_at;
COMMIT;

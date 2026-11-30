BEGIN;
ALTER TABLE platform.subscription_payment_attempts
  ADD COLUMN failed_at TIMESTAMPTZ,
  ADD COLUMN last_provider_event_id VARCHAR(180),
  ADD COLUMN last_payload_hash CHAR(64);
CREATE INDEX subscription_payment_attempt_failure_idx
  ON platform.subscription_payment_attempts(failed_at DESC) WHERE status='failed';
COMMIT;

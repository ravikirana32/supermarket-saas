BEGIN;
ALTER TABLE platform.subscription_refund_attempts
  ADD COLUMN failure_code VARCHAR(80),
  ADD COLUMN failed_at TIMESTAMPTZ,
  ADD COLUMN last_provider_event_id VARCHAR(180),
  ADD COLUMN last_payload_hash CHAR(64);
ALTER TABLE platform.provider_webhook_events
  ADD COLUMN entity_type VARCHAR(80),
  ADD COLUMN entity_id UUID;
CREATE INDEX subscription_refund_attempt_status_idx
  ON platform.subscription_refund_attempts(status,created_at DESC);
CREATE INDEX provider_webhook_event_entity_idx
  ON platform.provider_webhook_events(entity_type,entity_id)
  WHERE entity_type IS NOT NULL AND entity_id IS NOT NULL;
COMMIT;

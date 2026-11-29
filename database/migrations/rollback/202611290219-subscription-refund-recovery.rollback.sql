BEGIN;
DROP INDEX IF EXISTS platform.provider_webhook_event_entity_idx;
DROP INDEX IF EXISTS platform.subscription_refund_attempt_status_idx;
ALTER TABLE platform.provider_webhook_events DROP COLUMN IF EXISTS entity_type,DROP COLUMN IF EXISTS entity_id;
ALTER TABLE platform.subscription_refund_attempts
  DROP COLUMN IF EXISTS failure_code,DROP COLUMN IF EXISTS failed_at,
  DROP COLUMN IF EXISTS last_provider_event_id,DROP COLUMN IF EXISTS last_payload_hash;
COMMIT;

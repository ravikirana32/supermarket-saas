BEGIN;
ALTER TABLE identity.notification_outbox
  ADD COLUMN IF NOT EXISTS provider_outcome_unknown_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS notification_outbox_unknown_provider_outcome_idx
  ON identity.notification_outbox(sent_at)
  WHERE status='sent' AND provider_delivery_status IS NULL AND provider_outcome_unknown_at IS NULL;
ALTER TABLE identity.notification_delivery_attempts
  DROP CONSTRAINT IF EXISTS notification_delivery_attempts_event_type_check;
ALTER TABLE identity.notification_delivery_attempts
  ADD CONSTRAINT notification_delivery_attempts_event_type_check
  CHECK (event_type IN ('claimed','sent','failed','dead_letter','lease_recovered','fallback_queued','fallback_cancelled','outcome_unknown'));
CREATE INDEX IF NOT EXISTS notification_outbox_fallback_parent_idx
  ON identity.notification_outbox(tenant_id,fallback_outbox_id)
  WHERE fallback_outbox_id IS NOT NULL;
COMMIT;

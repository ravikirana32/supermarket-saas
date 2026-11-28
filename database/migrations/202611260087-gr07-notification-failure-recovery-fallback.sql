BEGIN;

ALTER TABLE identity.notification_delivery_attempts
  DROP CONSTRAINT IF EXISTS notification_delivery_attempts_event_type_check;
ALTER TABLE identity.notification_delivery_attempts
  ADD CONSTRAINT notification_delivery_attempts_event_type_check
  CHECK (event_type IN ('claimed','sent','failed','dead_letter','lease_recovered','fallback_queued'));

ALTER TABLE identity.notification_outbox
  ADD COLUMN IF NOT EXISTS delivery_failure_class VARCHAR(16),
  ADD COLUMN IF NOT EXISTS fallback_channel VARCHAR(20),
  ADD COLUMN IF NOT EXISTS fallback_destination VARCHAR(320),
  ADD COLUMN IF NOT EXISTS fallback_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fallback_dispatched_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS fallback_outbox_id UUID;

ALTER TABLE identity.notification_outbox
  DROP CONSTRAINT IF EXISTS notification_outbox_delivery_failure_class_check;
ALTER TABLE identity.notification_outbox
  ADD CONSTRAINT notification_outbox_delivery_failure_class_check
  CHECK (delivery_failure_class IS NULL OR delivery_failure_class IN ('transient','permanent'));
ALTER TABLE identity.notification_outbox
  DROP CONSTRAINT IF EXISTS notification_outbox_fallback_channel_check;
ALTER TABLE identity.notification_outbox
  ADD CONSTRAINT notification_outbox_fallback_channel_check
  CHECK (fallback_channel IS NULL OR fallback_channel IN ('email','sms'));
ALTER TABLE identity.notification_outbox
  DROP CONSTRAINT IF EXISTS notification_outbox_fallback_pair_check;
ALTER TABLE identity.notification_outbox
  ADD CONSTRAINT notification_outbox_fallback_pair_check
  CHECK ((fallback_channel IS NULL AND fallback_destination IS NULL AND fallback_verified_at IS NULL)
      OR (fallback_channel IS NOT NULL AND fallback_destination IS NOT NULL AND fallback_verified_at IS NOT NULL));
ALTER TABLE identity.notification_outbox
  DROP CONSTRAINT IF EXISTS notification_outbox_fallback_outbox_fk;
ALTER TABLE identity.notification_outbox
  ADD CONSTRAINT notification_outbox_fallback_outbox_fk
  FOREIGN KEY (fallback_outbox_id) REFERENCES identity.notification_outbox(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS notification_outbox_fallback_pending_idx
  ON identity.notification_outbox(fallback_dispatched_at,created_at)
  WHERE fallback_channel IS NOT NULL AND fallback_dispatched_at IS NULL;

-- Fallback destinations are intentionally not accepted from public/operator APIs.
-- Only trusted contact-verification flows may populate fallback_* and fallback_verified_at.
COMMENT ON COLUMN identity.notification_outbox.fallback_verified_at IS
  'Set only by trusted contact-verification workflows; required before cross-channel fallback.';
COMMENT ON COLUMN identity.notification_outbox.fallback_dispatched_at IS
  'One-shot guard: a fallback message is created at most once for the source outbox.';

COMMIT;

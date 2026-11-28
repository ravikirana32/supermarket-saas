BEGIN;

ALTER TABLE identity.notification_provider_events
  ADD COLUMN IF NOT EXISTS channel VARCHAR(20) NOT NULL DEFAULT 'email',
  ADD COLUMN IF NOT EXISTS payload_hash CHAR(64);

ALTER TABLE identity.notification_provider_events
  DROP CONSTRAINT IF EXISTS notification_provider_events_channel_check;
ALTER TABLE identity.notification_provider_events
  ADD CONSTRAINT notification_provider_events_channel_check CHECK(channel IN ('email','sms'));

-- Existing provider event IDs remain globally unique; channel and payload hash make
-- duplicate replay acceptance conditional on the exact original callback contents.
CREATE INDEX IF NOT EXISTS notification_provider_events_channel_time_idx
  ON identity.notification_provider_events(channel,occurred_at DESC);

COMMIT;

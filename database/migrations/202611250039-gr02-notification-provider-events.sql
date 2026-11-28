BEGIN;
ALTER TABLE identity.notification_outbox
  ADD COLUMN IF NOT EXISTS provider_message_id VARCHAR(200),
  ADD COLUMN IF NOT EXISTS provider_status_at TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS identity.notification_provider_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_event_id VARCHAR(200) NOT NULL UNIQUE,
  outbox_id UUID NOT NULL REFERENCES identity.notification_outbox(id) ON DELETE CASCADE,
  event_status VARCHAR(20) NOT NULL CHECK(event_status IN ('delivered','bounced','complained')),
  occurred_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_provider_events_outbox_idx ON identity.notification_provider_events(outbox_id,occurred_at DESC);
COMMIT;

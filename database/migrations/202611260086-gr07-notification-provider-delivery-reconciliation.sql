BEGIN;

ALTER TABLE identity.notification_outbox
  ADD COLUMN IF NOT EXISTS provider_delivery_status VARCHAR(24) NOT NULL DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS provider_delivery_error_code VARCHAR(80);
ALTER TABLE identity.notification_outbox
  DROP CONSTRAINT IF EXISTS notification_outbox_provider_delivery_status_check;
ALTER TABLE identity.notification_outbox
  ADD CONSTRAINT notification_outbox_provider_delivery_status_check
  CHECK (provider_delivery_status IN ('pending','delivered','bounced','complained','permanently_failed'));

ALTER TABLE identity.notification_provider_events
  ADD COLUMN IF NOT EXISTS provider_code VARCHAR(80) NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS tenant_id UUID,
  ADD COLUMN IF NOT EXISTS payload_hash CHAR(64),
  ADD COLUMN IF NOT EXISTS resolution VARCHAR(24) NOT NULL DEFAULT 'applied';
UPDATE identity.notification_provider_events e
   SET tenant_id=o.tenant_id
  FROM identity.notification_outbox o
 WHERE o.id=e.outbox_id AND e.tenant_id IS NULL;
ALTER TABLE identity.notification_provider_events
  DROP CONSTRAINT IF EXISTS notification_provider_events_event_status_check;
ALTER TABLE identity.notification_provider_events
  ADD CONSTRAINT notification_provider_events_event_status_check
  CHECK (event_status IN ('delivered','bounced','complained','permanently_failed'));
ALTER TABLE identity.notification_provider_events
  DROP CONSTRAINT IF EXISTS notification_provider_events_resolution_check;
ALTER TABLE identity.notification_provider_events
  ADD CONSTRAINT notification_provider_events_resolution_check
  CHECK (resolution IN ('applied','stale','conflict'));
CREATE INDEX IF NOT EXISTS notification_provider_events_tenant_time_idx
  ON identity.notification_provider_events(tenant_id,occurred_at DESC);

CREATE OR REPLACE FUNCTION identity.reject_notification_provider_event_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'notification provider events are append-only'; END;
$$;
DROP TRIGGER IF EXISTS notification_provider_events_immutable ON identity.notification_provider_events;
CREATE TRIGGER notification_provider_events_immutable
BEFORE UPDATE OR DELETE ON identity.notification_provider_events
FOR EACH ROW EXECUTE FUNCTION identity.reject_notification_provider_event_mutation();

ALTER TABLE identity.notification_provider_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.notification_provider_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_provider_events_tenant_policy ON identity.notification_provider_events;
CREATE POLICY notification_provider_events_tenant_policy ON identity.notification_provider_events
USING (tenant_id IS NULL OR tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
WITH CHECK (tenant_id IS NULL OR tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

COMMIT;

BEGIN;
CREATE TABLE IF NOT EXISTS identity.notification_sla_alert_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  alert_key VARCHAR(80) NOT NULL,
  severity VARCHAR(16) NOT NULL CHECK (severity IN ('warning','critical')),
  observed_count INTEGER NOT NULL CHECK (observed_count >= 0),
  threshold_count INTEGER NOT NULL CHECK (threshold_count >= 0),
  window_started_at TIMESTAMPTZ NOT NULL,
  window_ended_at TIMESTAMPTZ NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT notification_sla_alert_dedupe UNIQUE(tenant_id,alert_key,window_started_at)
);
CREATE INDEX IF NOT EXISTS notification_sla_alert_events_tenant_time_idx
  ON identity.notification_sla_alert_events(tenant_id,created_at DESC);
ALTER TABLE identity.notification_sla_alert_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.notification_sla_alert_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_sla_alert_events_tenant_policy ON identity.notification_sla_alert_events;
CREATE POLICY notification_sla_alert_events_tenant_policy ON identity.notification_sla_alert_events
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION identity.reject_notification_sla_alert_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'notification SLA alert events are append-only'; END;
$$;
DROP TRIGGER IF EXISTS notification_sla_alert_events_immutable ON identity.notification_sla_alert_events;
CREATE TRIGGER notification_sla_alert_events_immutable
BEFORE UPDATE OR DELETE ON identity.notification_sla_alert_events
FOR EACH ROW EXECUTE FUNCTION identity.reject_notification_sla_alert_mutation();
COMMIT;

BEGIN;

-- P129: severity-specific escalation policy, responder defaults and cooldown evidence.
CREATE TABLE IF NOT EXISTS identity.notification_oncall_health_escalation_policies (
  severity VARCHAR(12) PRIMARY KEY CHECK (severity IN ('warning','critical')),
  enabled BOOLEAN NOT NULL DEFAULT true,
  acknowledgement_sla_minutes INTEGER NOT NULL CHECK (acknowledgement_sla_minutes BETWEEN 5 AND 1440),
  escalation_interval_minutes INTEGER NOT NULL CHECK (escalation_interval_minutes BETWEEN 5 AND 1440),
  max_escalations INTEGER NOT NULL DEFAULT 3 CHECK (max_escalations BETWEEN 0 AND 10),
  cooldown_minutes INTEGER NOT NULL DEFAULT 30 CHECK (cooldown_minutes BETWEEN 0 AND 10080),
  primary_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  backup_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  escalation_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(escalation_user_ids)='array' AND jsonb_array_length(escalation_user_ids)<=5),
  updated_by_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (primary_user_id IS NULL OR backup_user_id IS NULL OR primary_user_id <> backup_user_id)
);
INSERT INTO identity.notification_oncall_health_escalation_policies
  (severity,enabled,acknowledgement_sla_minutes,escalation_interval_minutes,max_escalations,cooldown_minutes)
VALUES ('warning',true,30,60,0,30),('critical',true,15,15,3,30)
ON CONFLICT (severity) DO NOTHING;

CREATE TABLE IF NOT EXISTS identity.notification_oncall_health_policy_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  severity VARCHAR(12) NOT NULL CHECK (severity IN ('warning','critical')),
  actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  before_policy JSONB NOT NULL,
  after_policy JSONB NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_oncall_health_policy_events_recent_idx
  ON identity.notification_oncall_health_policy_events(severity,occurred_at DESC);

ALTER TABLE identity.notification_oncall_worker_health_incident_events
  DROP CONSTRAINT IF EXISTS notification_oncall_worker_health_incident_events_event_type_check;
ALTER TABLE identity.notification_oncall_worker_health_incident_events
  ADD CONSTRAINT notification_oncall_worker_health_incident_events_event_type_check
  CHECK (event_type IN ('created','acknowledged','assigned','escalated','resolved','reopened','suppressed','policy_updated','auto_assigned'));

CREATE INDEX IF NOT EXISTS notification_oncall_worker_health_ageing_idx
  ON identity.notification_oncall_worker_health_findings(status,severity,first_seen_at)
  WHERE status IN ('open','acknowledged','escalated');
CREATE INDEX IF NOT EXISTS notification_oncall_worker_health_resolution_idx
  ON identity.notification_oncall_worker_health_findings(resolved_at DESC)
  WHERE resolved_at IS NOT NULL;

COMMENT ON TABLE identity.notification_oncall_health_escalation_policies IS
  'Platform-only severity-specific worker-health incident escalation policy; never dispatches customer notifications.';
COMMENT ON TABLE identity.notification_oncall_health_policy_events IS
  'Append-only history of changes to worker-health incident escalation policy.';

CREATE OR REPLACE FUNCTION identity.prevent_notification_oncall_health_policy_event_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'worker health policy events are append-only' USING ERRCODE='55000';
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_health_policy_events_immutable_trg
  ON identity.notification_oncall_health_policy_events;
CREATE TRIGGER notification_oncall_health_policy_events_immutable_trg
  BEFORE UPDATE OR DELETE ON identity.notification_oncall_health_policy_events
  FOR EACH ROW EXECUTE FUNCTION identity.prevent_notification_oncall_health_policy_event_mutation();

COMMIT;

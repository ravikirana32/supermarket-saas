BEGIN;

-- P130: durable responder progression and explicit uncovered/rejection evidence.
ALTER TABLE identity.notification_oncall_worker_health_findings
  ADD COLUMN IF NOT EXISTS attempted_responder_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS responder_level INTEGER NOT NULL DEFAULT 0 CHECK (responder_level BETWEEN 0 AND 7),
  ADD COLUMN IF NOT EXISTS responder_ack_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS uncovered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_responder_rejection_at TIMESTAMPTZ;

ALTER TABLE identity.notification_oncall_worker_health_findings
  ADD CONSTRAINT notification_oncall_worker_health_attempted_responders_array_check
  CHECK (jsonb_typeof(attempted_responder_user_ids)='array' AND jsonb_array_length(attempted_responder_user_ids)<=8);

ALTER TABLE identity.notification_oncall_worker_health_incident_events
  DROP CONSTRAINT IF EXISTS notification_oncall_worker_health_incident_events_event_type_check;
ALTER TABLE identity.notification_oncall_worker_health_incident_events
  ADD CONSTRAINT notification_oncall_worker_health_incident_events_event_type_check
  CHECK (event_type IN ('created','acknowledged','assigned','escalated','resolved','reopened','suppressed','policy_updated','auto_assigned','rejected','uncovered'));
ALTER TABLE identity.notification_oncall_worker_health_incident_events
  ADD COLUMN IF NOT EXISTS event_key VARCHAR(180);
CREATE UNIQUE INDEX IF NOT EXISTS notification_oncall_health_incident_event_key_uq
  ON identity.notification_oncall_worker_health_incident_events(finding_id,event_key)
  WHERE event_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS notification_oncall_health_responder_due_idx
  ON identity.notification_oncall_worker_health_findings(responder_ack_due_at,id)
  WHERE status IN ('open','escalated') AND responder_ack_due_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS notification_oncall_health_uncovered_idx
  ON identity.notification_oncall_worker_health_findings(uncovered_at DESC)
  WHERE status IN ('open','escalated') AND uncovered_at IS NOT NULL;

COMMENT ON COLUMN identity.notification_oncall_worker_health_findings.attempted_responder_user_ids IS
  'Ordered responder IDs already offered this incident; prevents repeated assignment during escalation.';
COMMENT ON COLUMN identity.notification_oncall_worker_health_findings.responder_ack_due_at IS
  'Per-responder acknowledgement deadline; escalation worker advances after this instant.';
COMMENT ON COLUMN identity.notification_oncall_worker_health_findings.uncovered_at IS
  'Timestamp when configured responder ladder had no further eligible operator.';


-- Worker-health incidents are platform-wide (not tenant scoped), so they use
-- a dedicated platform responder schedule rather than tenant alert schedules.
ALTER TABLE identity.notification_oncall_health_escalation_policies
  ADD COLUMN IF NOT EXISTS require_oncall_schedule BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS identity.notification_oncall_health_responder_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  timezone VARCHAR(80) NOT NULL DEFAULT 'UTC',
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_by_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS notification_oncall_health_responder_schedule_active_idx
  ON identity.notification_oncall_health_responder_schedules(user_id,starts_at,ends_at)
  WHERE enabled=true;

CREATE OR REPLACE FUNCTION identity.prevent_notification_oncall_health_responder_schedule_overlap()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Serialize schedule writes per user, including the empty-set case.
  PERFORM id FROM identity.users WHERE id=NEW.user_id FOR UPDATE;
  IF NEW.enabled AND EXISTS (
    SELECT 1 FROM identity.notification_oncall_health_responder_schedules s
    WHERE s.user_id=NEW.user_id AND s.enabled=true AND s.id<>NEW.id
      AND s.starts_at<NEW.ends_at AND s.ends_at>NEW.starts_at
  ) THEN
    RAISE EXCEPTION 'overlapping platform responder schedule' USING ERRCODE='23505';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_health_responder_schedule_overlap_trg
  ON identity.notification_oncall_health_responder_schedules;
CREATE TRIGGER notification_oncall_health_responder_schedule_overlap_trg
  BEFORE INSERT OR UPDATE OF user_id,starts_at,ends_at,enabled
  ON identity.notification_oncall_health_responder_schedules
  FOR EACH ROW EXECUTE FUNCTION identity.prevent_notification_oncall_health_responder_schedule_overlap();

COMMENT ON TABLE identity.notification_oncall_health_responder_schedules IS
  'Platform-wide on-call windows for worker-health incident responders; separate from tenant-scoped alert coverage schedules.';

COMMIT;

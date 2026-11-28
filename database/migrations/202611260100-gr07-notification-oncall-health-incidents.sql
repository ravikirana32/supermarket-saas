BEGIN;

-- P128 turns persistent health findings into an operator-managed incident lifecycle.
ALTER TABLE identity.notification_oncall_worker_health_findings
  DROP CONSTRAINT IF EXISTS notification_oncall_worker_health_findings_status_check;
ALTER TABLE identity.notification_oncall_worker_health_findings
  ADD CONSTRAINT notification_oncall_worker_health_findings_status_check
  CHECK (status IN ('open','acknowledged','escalated','resolved'));

ALTER TABLE identity.notification_oncall_worker_health_findings
  ADD COLUMN IF NOT EXISTS acknowledgement_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS incident_owner_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS escalation_count INTEGER NOT NULL DEFAULT 0 CHECK (escalation_count BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS last_escalated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS resolution_note VARCHAR(500),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE identity.notification_oncall_worker_health_findings
SET acknowledgement_due_at = COALESCE(acknowledged_at, first_seen_at) + make_interval(mins => 15)
WHERE status='open' AND acknowledgement_due_at IS NULL;

DROP INDEX IF EXISTS identity.notification_oncall_worker_health_one_open_finding_idx;
CREATE UNIQUE INDEX notification_oncall_worker_health_one_active_incident_idx
  ON identity.notification_oncall_worker_health_findings(worker_name)
  WHERE status IN ('open','acknowledged','escalated');
CREATE INDEX IF NOT EXISTS notification_oncall_worker_health_incident_sla_idx
  ON identity.notification_oncall_worker_health_findings(status,acknowledgement_due_at)
  WHERE status IN ('open','acknowledged','escalated');
CREATE INDEX IF NOT EXISTS notification_oncall_worker_health_owner_idx
  ON identity.notification_oncall_worker_health_findings(incident_owner_user_id,status);

CREATE TABLE IF NOT EXISTS identity.notification_oncall_worker_health_incident_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  finding_id UUID NOT NULL REFERENCES identity.notification_oncall_worker_health_findings(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  event_type VARCHAR(24) NOT NULL CHECK (event_type IN ('created','acknowledged','assigned','escalated','resolved','reopened')),
  note VARCHAR(500),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_oncall_worker_health_incident_events_recent_idx
  ON identity.notification_oncall_worker_health_incident_events(finding_id,occurred_at DESC);

CREATE OR REPLACE FUNCTION identity.prevent_notification_oncall_worker_health_incident_event_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'worker health incident events are append-only' USING ERRCODE='55000';
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_worker_health_incident_events_immutable_trg
  ON identity.notification_oncall_worker_health_incident_events;
CREATE TRIGGER notification_oncall_worker_health_incident_events_immutable_trg
  BEFORE UPDATE OR DELETE ON identity.notification_oncall_worker_health_incident_events
  FOR EACH ROW EXECUTE FUNCTION identity.prevent_notification_oncall_worker_health_incident_event_mutation();

INSERT INTO identity.notification_oncall_worker_health_incident_events(finding_id,event_type,note,metadata)
SELECT id,'created','P128 incident history initialized',jsonb_build_object('source','migration-100')
FROM identity.notification_oncall_worker_health_findings
WHERE NOT EXISTS (
  SELECT 1 FROM identity.notification_oncall_worker_health_incident_events e WHERE e.finding_id=notification_oncall_worker_health_findings.id
);

COMMIT;

BEGIN;

-- P140: durable identity for each remediation-progress cycle and every event in it.
ALTER TABLE identity.notification_oncall_worker_health_findings
  ADD COLUMN IF NOT EXISTS recovery_progress_cycle_id UUID;
ALTER TABLE identity.notification_oncall_worker_health_incident_events
  ADD COLUMN IF NOT EXISTS recovery_progress_cycle_id UUID;

-- Legacy event pairing: each explicit progress update starts a new cycle.
-- Events before the first update remain grouped into the finding's legacy cycle 0.
WITH ordered AS (
  SELECT id, finding_id,
    SUM(CASE WHEN event_type='recovery_progress_updated' THEN 1 ELSE 0 END)
      OVER (PARTITION BY finding_id ORDER BY occurred_at,id ROWS UNBOUNDED PRECEDING) AS cycle_number
  FROM identity.notification_oncall_worker_health_incident_events
  WHERE event_type IN (
    'recovery_progress_updated','recovery_progress_overdue','recovery_progress_escalated',
    'recovery_progress_escalation_acknowledged','recovery_progress_escalation_rejected',
    'recovery_progress_escalation_ack_overdue','recovery_progress_escalation_unassigned',
    'recovery_progress_escalation_exhausted','recovery_progress_owner_reassigned','recovery_closure_verified'
  )
), legacy_ids AS (
  SELECT id, md5(finding_id::text || ':recovery-progress-cycle:' || cycle_number::text)::uuid AS cycle_id
  FROM ordered
)
UPDATE identity.notification_oncall_worker_health_incident_events e
SET recovery_progress_cycle_id=l.cycle_id
FROM legacy_ids l
WHERE e.id=l.id AND e.recovery_progress_cycle_id IS NULL;

-- Point each current finding at the most recent cycle represented in its event history.
UPDATE identity.notification_oncall_worker_health_findings f
SET recovery_progress_cycle_id=(
  SELECT e.recovery_progress_cycle_id
  FROM identity.notification_oncall_worker_health_incident_events e
  WHERE e.finding_id=f.id AND e.recovery_progress_cycle_id IS NOT NULL
  ORDER BY e.occurred_at DESC,e.id DESC LIMIT 1
)
WHERE f.recovery_progress_cycle_id IS NULL
  AND EXISTS (SELECT 1 FROM identity.notification_oncall_worker_health_incident_events e WHERE e.finding_id=f.id AND e.recovery_progress_cycle_id IS NOT NULL);

-- Current active remediation without an event history still receives a stable legacy cycle.
UPDATE identity.notification_oncall_worker_health_findings
SET recovery_progress_cycle_id=md5(id::text || ':recovery-progress-cycle:legacy-active')::uuid
WHERE recovery_progress_cycle_id IS NULL
  AND (recovery_progress_due_at IS NOT NULL OR recovery_progress_overdue_at IS NOT NULL);

CREATE OR REPLACE FUNCTION identity.assign_recovery_progress_event_cycle_id()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.recovery_progress_cycle_id IS NULL AND NEW.event_type IN (
    'recovery_progress_updated','recovery_progress_overdue','recovery_progress_escalated',
    'recovery_progress_escalation_acknowledged','recovery_progress_escalation_rejected',
    'recovery_progress_escalation_ack_overdue','recovery_progress_escalation_unassigned',
    'recovery_progress_escalation_exhausted','recovery_progress_owner_reassigned','recovery_closure_verified'
  ) THEN
    SELECT recovery_progress_cycle_id INTO NEW.recovery_progress_cycle_id
    FROM identity.notification_oncall_worker_health_findings WHERE id=NEW.finding_id;
    IF NEW.recovery_progress_cycle_id IS NULL THEN
      UPDATE identity.notification_oncall_worker_health_findings
      SET recovery_progress_cycle_id=gen_random_uuid()
      WHERE id=NEW.finding_id AND recovery_progress_cycle_id IS NULL
      RETURNING recovery_progress_cycle_id INTO NEW.recovery_progress_cycle_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_recovery_progress_cycle_id_trg
  ON identity.notification_oncall_worker_health_incident_events;
CREATE TRIGGER notification_oncall_recovery_progress_cycle_id_trg
BEFORE INSERT ON identity.notification_oncall_worker_health_incident_events
FOR EACH ROW EXECUTE FUNCTION identity.assign_recovery_progress_event_cycle_id();

ALTER TABLE identity.notification_oncall_worker_health_incident_events
  DROP CONSTRAINT IF EXISTS notification_oncall_progress_event_cycle_required_check;
ALTER TABLE identity.notification_oncall_worker_health_incident_events
  ADD CONSTRAINT notification_oncall_progress_event_cycle_required_check CHECK (
    event_type NOT IN (
      'recovery_progress_updated','recovery_progress_overdue','recovery_progress_escalated',
      'recovery_progress_escalation_acknowledged','recovery_progress_escalation_rejected',
      'recovery_progress_escalation_ack_overdue','recovery_progress_escalation_unassigned',
      'recovery_progress_escalation_exhausted','recovery_progress_owner_reassigned','recovery_closure_verified'
    ) OR recovery_progress_cycle_id IS NOT NULL
  ) NOT VALID;
ALTER TABLE identity.notification_oncall_worker_health_incident_events
  VALIDATE CONSTRAINT notification_oncall_progress_event_cycle_required_check;

CREATE INDEX IF NOT EXISTS notification_oncall_recovery_progress_cycle_events_idx
  ON identity.notification_oncall_worker_health_incident_events(recovery_progress_cycle_id,occurred_at,id)
  WHERE recovery_progress_cycle_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS notification_oncall_recovery_progress_cycle_finding_idx
  ON identity.notification_oncall_worker_health_findings(recovery_progress_cycle_id,severity,id)
  WHERE recovery_progress_cycle_id IS NOT NULL;

COMMENT ON COLUMN identity.notification_oncall_worker_health_findings.recovery_progress_cycle_id IS
  'Current remediation-progress cycle identity; rotated when an operator records new remediation progress.';
COMMENT ON COLUMN identity.notification_oncall_worker_health_incident_events.recovery_progress_cycle_id IS
  'Cycle identity captured for immutable remediation-progress, escalation and closure events.';

COMMIT;

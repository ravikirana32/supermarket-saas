BEGIN;

-- P132 separates platform recovery coordination from the current on-call responder.
ALTER TABLE identity.notification_oncall_worker_health_findings
  ADD COLUMN IF NOT EXISTS recovery_owner_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS recovery_claimed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_note VARCHAR(500);

ALTER TABLE identity.notification_oncall_worker_health_incident_events
  DROP CONSTRAINT IF EXISTS notification_oncall_worker_health_incident_events_event_type_check;
ALTER TABLE identity.notification_oncall_worker_health_incident_events
  ADD CONSTRAINT notification_oncall_worker_health_incident_events_event_type_check
  CHECK (event_type IN (
    'created','acknowledged','assigned','escalated','resolved','reopened','suppressed',
    'policy_updated','auto_assigned','rejected','uncovered',
    'recovery_claimed','recovery_released','recovery_completed'
  ));

CREATE INDEX IF NOT EXISTS notification_oncall_health_recovery_queue_idx
  ON identity.notification_oncall_worker_health_findings(severity,uncovered_at,first_seen_at)
  WHERE status IN ('open','acknowledged','escalated') AND uncovered_at IS NOT NULL
    AND recovery_completed_at IS NULL;
CREATE INDEX IF NOT EXISTS notification_oncall_health_recovery_owner_idx
  ON identity.notification_oncall_worker_health_findings(recovery_owner_user_id,recovery_completed_at)
  WHERE recovery_owner_user_id IS NOT NULL;

COMMENT ON COLUMN identity.notification_oncall_worker_health_findings.recovery_owner_user_id IS
  'Platform operator coordinating remediation; intentionally distinct from incident_owner_user_id (on-call responder).';
COMMENT ON COLUMN identity.notification_oncall_worker_health_findings.recovery_completed_at IS
  'Timestamp when operator recovery work was completed; incident resolution remains a separate lifecycle action.';

COMMIT;

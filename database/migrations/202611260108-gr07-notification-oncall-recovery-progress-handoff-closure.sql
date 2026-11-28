BEGIN;

ALTER TABLE identity.notification_oncall_recovery_breach_escalation_policies
  ADD COLUMN IF NOT EXISTS progress_sla_minutes INTEGER NOT NULL DEFAULT 120
    CHECK (progress_sla_minutes BETWEEN 5 AND 20160);
UPDATE identity.notification_oncall_recovery_breach_escalation_policies
SET progress_sla_minutes=CASE severity WHEN 'critical' THEN 30 ELSE 120 END;

ALTER TABLE identity.notification_oncall_worker_health_findings
  ADD COLUMN IF NOT EXISTS recovery_progress_note VARCHAR(500),
  ADD COLUMN IF NOT EXISTS recovery_progress_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_progress_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_progress_overdue_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_handoff_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_handoff_by_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS recovery_handoff_note VARCHAR(500),
  ADD COLUMN IF NOT EXISTS recovery_closure_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_closure_verified_by_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS recovery_closure_verification_note VARCHAR(500);

ALTER TABLE identity.notification_oncall_worker_health_incident_events
  DROP CONSTRAINT IF EXISTS notification_oncall_worker_health_incident_events_event_type_check;
ALTER TABLE identity.notification_oncall_worker_health_incident_events
  ADD CONSTRAINT notification_oncall_worker_health_incident_events_event_type_check
  CHECK (event_type IN (
    'created','acknowledged','assigned','escalated','resolved','reopened','suppressed',
    'policy_updated','auto_assigned','rejected','uncovered','recovery_claimed',
    'recovery_released','recovery_completed','recovery_transferred','recovery_reclaimed',
    'recovery_sla_warning','recovery_sla_breached','recovery_breach_reviewed',
    'recovery_breach_escalated','recovery_breach_escalation_acknowledged',
    'recovery_breach_escalation_rejected','recovery_breach_escalation_unassigned',
    'recovery_breach_escalation_ack_overdue','recovery_breach_escalation_exhausted',
    'recovery_progress_updated','recovery_progress_overdue','recovery_escalation_handoff',
    'recovery_closure_verified'
  ));

CREATE TABLE IF NOT EXISTS identity.notification_oncall_recovery_progress_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  finding_id UUID NOT NULL REFERENCES identity.notification_oncall_worker_health_findings(id),
  actor_user_id UUID,
  escalation_level SMALLINT NOT NULL CHECK (escalation_level BETWEEN 1 AND 2),
  progress_note VARCHAR(500) NOT NULL,
  progress_due_at TIMESTAMPTZ NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_oncall_recovery_progress_history_idx
  ON identity.notification_oncall_recovery_progress_history(finding_id,recorded_at DESC);
CREATE OR REPLACE FUNCTION identity.prevent_oncall_recovery_progress_history_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'RECOVERY_PROGRESS_HISTORY_IS_APPEND_ONLY';
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_recovery_progress_history_immutable
  ON identity.notification_oncall_recovery_progress_history;
CREATE TRIGGER notification_oncall_recovery_progress_history_immutable
  BEFORE UPDATE OR DELETE ON identity.notification_oncall_recovery_progress_history
  FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_recovery_progress_history_mutation();

CREATE INDEX IF NOT EXISTS notification_oncall_recovery_progress_due_idx
  ON identity.notification_oncall_worker_health_findings(recovery_progress_due_at)
  WHERE recovery_breach_escalation_status='acknowledged'
    AND recovery_completed_at IS NULL AND recovery_progress_due_at IS NOT NULL;

COMMENT ON COLUMN identity.notification_oncall_worker_health_findings.recovery_owner_user_id IS
  'Platform recovery coordinator; distinct from the escalation owner and on-call responder.';
COMMENT ON COLUMN identity.notification_oncall_worker_health_findings.recovery_closure_verified_at IS
  'Operator verification timestamp; does not itself resolve the incident.';

COMMIT;

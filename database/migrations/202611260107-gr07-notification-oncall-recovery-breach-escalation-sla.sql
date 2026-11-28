BEGIN;

ALTER TABLE identity.notification_oncall_recovery_breach_escalation_policies
  ADD COLUMN IF NOT EXISTS level_one_ack_sla_minutes INTEGER NOT NULL DEFAULT 15 CHECK (level_one_ack_sla_minutes BETWEEN 1 AND 10080),
  ADD COLUMN IF NOT EXISTS level_two_ack_sla_minutes INTEGER NOT NULL DEFAULT 30 CHECK (level_two_ack_sla_minutes BETWEEN 1 AND 20160);

ALTER TABLE identity.notification_oncall_worker_health_findings
  ADD COLUMN IF NOT EXISTS recovery_breach_escalation_ack_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_breach_escalation_exhausted_at TIMESTAMPTZ;

ALTER TABLE identity.notification_oncall_worker_health_findings
  DROP CONSTRAINT IF EXISTS notification_oncall_worker_health_findings_recovery_breach_escalation_status_check;
ALTER TABLE identity.notification_oncall_worker_health_findings
  ADD CONSTRAINT notification_oncall_worker_health_findings_recovery_breach_escalation_status_check
  CHECK (recovery_breach_escalation_status IN ('pending','acknowledged','rejected','unassigned','exhausted'));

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
    'recovery_breach_escalation_ack_overdue','recovery_breach_escalation_exhausted'
  ));

CREATE TABLE IF NOT EXISTS identity.notification_oncall_recovery_breach_escalation_policy_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  severity TEXT NOT NULL CHECK (severity IN ('warning','critical')),
  before_policy JSONB NOT NULL,
  after_policy JSONB NOT NULL,
  changed_by_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  change_reason VARCHAR(500)
);
CREATE INDEX IF NOT EXISTS notification_oncall_recovery_breach_policy_history_idx
  ON identity.notification_oncall_recovery_breach_escalation_policy_history(severity,changed_at DESC);
CREATE OR REPLACE FUNCTION identity.prevent_oncall_recovery_breach_policy_history_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'RECOVERY_BREACH_ESCALATION_POLICY_HISTORY_IS_APPEND_ONLY';
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_recovery_breach_policy_history_immutable
  ON identity.notification_oncall_recovery_breach_escalation_policy_history;
CREATE TRIGGER notification_oncall_recovery_breach_policy_history_immutable
  BEFORE UPDATE OR DELETE ON identity.notification_oncall_recovery_breach_escalation_policy_history
  FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_recovery_breach_policy_history_mutation();

CREATE INDEX IF NOT EXISTS notification_oncall_recovery_breach_ack_due_idx
  ON identity.notification_oncall_worker_health_findings(recovery_breach_escalation_ack_due_at,recovery_breach_escalation_level)
  WHERE recovery_breach_escalation_status='pending' AND recovery_completed_at IS NULL;

COMMIT;

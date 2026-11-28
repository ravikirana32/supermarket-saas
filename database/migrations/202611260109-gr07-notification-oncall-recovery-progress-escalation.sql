BEGIN;

ALTER TABLE identity.notification_oncall_recovery_breach_escalation_policies
  ADD COLUMN IF NOT EXISTS progress_level_one_after_minutes INTEGER NOT NULL DEFAULT 5 CHECK (progress_level_one_after_minutes BETWEEN 1 AND 10080),
  ADD COLUMN IF NOT EXISTS progress_level_two_after_minutes INTEGER NOT NULL DEFAULT 30 CHECK (progress_level_two_after_minutes BETWEEN 2 AND 20160),
  ADD COLUMN IF NOT EXISTS progress_level_one_ack_sla_minutes INTEGER NOT NULL DEFAULT 15 CHECK (progress_level_one_ack_sla_minutes BETWEEN 1 AND 10080),
  ADD COLUMN IF NOT EXISTS progress_level_two_ack_sla_minutes INTEGER NOT NULL DEFAULT 30 CHECK (progress_level_two_ack_sla_minutes BETWEEN 1 AND 20160);

ALTER TABLE identity.notification_oncall_worker_health_findings
  ADD COLUMN IF NOT EXISTS recovery_progress_escalation_level SMALLINT NOT NULL DEFAULT 0 CHECK (recovery_progress_escalation_level BETWEEN 0 AND 2),
  ADD COLUMN IF NOT EXISTS recovery_progress_escalation_owner_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS recovery_progress_escalation_status TEXT NOT NULL DEFAULT 'not_started',
  ADD COLUMN IF NOT EXISTS recovery_progress_escalation_ack_due_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_progress_escalated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_progress_escalation_acknowledged_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_progress_escalation_exhausted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_progress_escalation_note VARCHAR(500);
ALTER TABLE identity.notification_oncall_worker_health_findings
  DROP CONSTRAINT IF EXISTS notification_oncall_worker_health_findings_progress_escalation_status_check;
ALTER TABLE identity.notification_oncall_worker_health_findings
  ADD CONSTRAINT notification_oncall_worker_health_findings_progress_escalation_status_check
  CHECK (recovery_progress_escalation_status IN ('not_started','pending','acknowledged','rejected','unassigned','exhausted'));

ALTER TABLE identity.notification_oncall_worker_health_incident_events
  DROP CONSTRAINT IF EXISTS notification_oncall_worker_health_incident_events_event_type_check;
ALTER TABLE identity.notification_oncall_worker_health_incident_events
  ADD CONSTRAINT notification_oncall_worker_health_incident_events_event_type_check
  CHECK (event_type IN (
    'created','acknowledged','assigned','escalated','resolved','reopened','suppressed','policy_updated','auto_assigned','rejected','uncovered',
    'recovery_claimed','recovery_released','recovery_completed','recovery_transferred','recovery_reclaimed','recovery_sla_warning','recovery_sla_breached',
    'recovery_breach_reviewed','recovery_breach_escalated','recovery_breach_escalation_acknowledged','recovery_breach_escalation_rejected',
    'recovery_breach_escalation_unassigned','recovery_breach_escalation_ack_overdue','recovery_breach_escalation_exhausted','recovery_progress_updated',
    'recovery_progress_overdue','recovery_escalation_handoff','recovery_closure_verified','recovery_progress_escalated',
    'recovery_progress_escalation_acknowledged','recovery_progress_escalation_rejected','recovery_progress_escalation_unassigned',
    'recovery_progress_escalation_ack_overdue','recovery_progress_escalation_exhausted','recovery_progress_owner_reassigned'
  ));

CREATE INDEX IF NOT EXISTS notification_oncall_progress_escalation_due_idx
  ON identity.notification_oncall_worker_health_findings(recovery_progress_escalation_status,recovery_progress_escalation_ack_due_at)
  WHERE recovery_progress_overdue_at IS NOT NULL AND recovery_completed_at IS NULL;

COMMIT;

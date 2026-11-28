BEGIN;

-- P139: accelerate bounded historical recovery-progress event reporting.
CREATE INDEX IF NOT EXISTS notification_oncall_recovery_progress_event_type_recent_idx
  ON identity.notification_oncall_worker_health_incident_events(event_type, occurred_at DESC, finding_id)
  WHERE event_type IN (
    'recovery_progress_overdue',
    'recovery_progress_escalated',
    'recovery_progress_escalation_acknowledged',
    'recovery_progress_escalation_rejected',
    'recovery_progress_escalation_ack_overdue',
    'recovery_progress_escalation_unassigned',
    'recovery_progress_escalation_exhausted',
    'recovery_progress_owner_reassigned',
    'recovery_progress_updated',
    'recovery_closure_verified'
  );

CREATE INDEX IF NOT EXISTS notification_oncall_recovery_progress_finding_severity_idx
  ON identity.notification_oncall_worker_health_findings(severity, recovery_progress_overdue_at DESC, id)
  WHERE recovery_progress_overdue_at IS NOT NULL;

COMMENT ON INDEX identity.notification_oncall_recovery_progress_event_type_recent_idx IS
  'Supports bounded P139 recovery progress escalation event history and effectiveness analytics.';

COMMIT;

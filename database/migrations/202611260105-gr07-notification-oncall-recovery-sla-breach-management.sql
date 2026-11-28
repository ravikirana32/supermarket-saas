BEGIN;

ALTER TABLE identity.notification_oncall_worker_health_findings
  ADD COLUMN IF NOT EXISTS recovery_sla_basis_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_sla_warning_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_sla_breached_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_breach_reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_breach_reviewed_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS recovery_breach_review_note VARCHAR(500);

ALTER TABLE identity.notification_oncall_worker_health_incident_events
  DROP CONSTRAINT IF EXISTS notification_oncall_worker_health_incident_events_event_type_check;
ALTER TABLE identity.notification_oncall_worker_health_incident_events
  ADD CONSTRAINT notification_oncall_worker_health_incident_events_event_type_check
  CHECK (event_type IN (
    'created','acknowledged','assigned','escalated','resolved','reopened','suppressed',
    'policy_updated','auto_assigned','rejected','uncovered','recovery_claimed',
    'recovery_released','recovery_completed','recovery_transferred','recovery_reclaimed',
    'recovery_sla_warning','recovery_sla_breached','recovery_breach_reviewed'
  ));

CREATE INDEX IF NOT EXISTS notification_oncall_health_recovery_sla_breach_idx
  ON identity.notification_oncall_worker_health_findings(severity,recovery_sla_breached_at,recovery_breach_reviewed_at)
  WHERE recovery_sla_breached_at IS NOT NULL AND recovery_completed_at IS NULL
    AND status IN ('open','acknowledged','escalated');

COMMENT ON COLUMN identity.notification_oncall_worker_health_findings.recovery_sla_basis_at IS
  'Timestamp basis for the current recovery SLA cycle; changes when recovery ownership/claim basis changes.';
COMMENT ON COLUMN identity.notification_oncall_worker_health_findings.recovery_sla_breached_at IS
  'First detection time for the current recovery SLA breach cycle.';
COMMENT ON COLUMN identity.notification_oncall_worker_health_findings.recovery_breach_reviewed_at IS
  'Operator review timestamp for the current recovery SLA breach cycle; does not resolve the incident.';

COMMIT;

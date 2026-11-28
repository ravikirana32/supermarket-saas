BEGIN;

CREATE TABLE IF NOT EXISTS identity.notification_oncall_recovery_breach_escalation_policies (
  severity TEXT PRIMARY KEY CHECK (severity IN ('warning','critical')),
  level_one_after_minutes INTEGER NOT NULL DEFAULT 15 CHECK (level_one_after_minutes BETWEEN 5 AND 10080),
  level_two_after_minutes INTEGER NOT NULL DEFAULT 30 CHECK (level_two_after_minutes BETWEEN 10 AND 20160),
  level_one_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  level_two_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  enabled BOOLEAN NOT NULL DEFAULT false,
  updated_by_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (level_two_after_minutes > level_one_after_minutes)
);
INSERT INTO identity.notification_oncall_recovery_breach_escalation_policies(severity)
VALUES ('warning'),('critical') ON CONFLICT (severity) DO NOTHING;

ALTER TABLE identity.notification_oncall_worker_health_findings
  ADD COLUMN IF NOT EXISTS recovery_breach_escalation_level SMALLINT NOT NULL DEFAULT 0 CHECK (recovery_breach_escalation_level BETWEEN 0 AND 2),
  ADD COLUMN IF NOT EXISTS recovery_breach_escalation_owner_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS recovery_breach_escalation_status TEXT NOT NULL DEFAULT 'pending' CHECK (recovery_breach_escalation_status IN ('pending','acknowledged','rejected','unassigned')),
  ADD COLUMN IF NOT EXISTS recovery_breach_escalated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_breach_escalation_acknowledged_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_breach_escalation_note VARCHAR(500);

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
    'recovery_breach_escalation_rejected','recovery_breach_escalation_unassigned'
  ));
CREATE INDEX IF NOT EXISTS notification_oncall_recovery_breach_escalation_due_idx
  ON identity.notification_oncall_worker_health_findings(recovery_sla_breached_at,recovery_breach_escalation_level,recovery_breach_escalated_at)
  WHERE recovery_sla_breached_at IS NOT NULL AND recovery_completed_at IS NULL
    AND status IN ('open','acknowledged','escalated');

COMMIT;

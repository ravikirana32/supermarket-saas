BEGIN;

-- Per-severity operator recovery ageing policy. Warning threshold must precede stale takeover.
CREATE TABLE IF NOT EXISTS identity.notification_oncall_recovery_policies (
  severity VARCHAR(16) PRIMARY KEY CHECK (severity IN ('warning','critical')),
  warning_after_minutes INTEGER NOT NULL DEFAULT 30 CHECK (warning_after_minutes BETWEEN 5 AND 10080),
  stale_after_minutes INTEGER NOT NULL DEFAULT 60 CHECK (stale_after_minutes BETWEEN 10 AND 20160),
  updated_by_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (stale_after_minutes > warning_after_minutes)
);
INSERT INTO identity.notification_oncall_recovery_policies(severity,warning_after_minutes,stale_after_minutes)
VALUES ('warning',30,60),('critical',10,20)
ON CONFLICT(severity) DO NOTHING;

ALTER TABLE identity.notification_oncall_worker_health_incident_events
  DROP CONSTRAINT IF EXISTS notification_oncall_worker_health_incident_events_event_type_check;
ALTER TABLE identity.notification_oncall_worker_health_incident_events
  ADD CONSTRAINT notification_oncall_worker_health_incident_events_event_type_check
  CHECK (event_type IN (
    'created','acknowledged','assigned','escalated','resolved','reopened','suppressed',
    'policy_updated','auto_assigned','rejected','uncovered','recovery_claimed',
    'recovery_released','recovery_completed','recovery_transferred','recovery_reclaimed'
  ));

CREATE INDEX IF NOT EXISTS notification_oncall_health_recovery_claim_age_idx
  ON identity.notification_oncall_worker_health_findings(severity,recovery_claimed_at)
  WHERE recovery_owner_user_id IS NOT NULL AND recovery_completed_at IS NULL
    AND status IN ('open','acknowledged','escalated');

COMMENT ON TABLE identity.notification_oncall_recovery_policies IS
  'Platform-level warning and stale-claim thresholds for uncovered incident recovery ownership.';

COMMIT;

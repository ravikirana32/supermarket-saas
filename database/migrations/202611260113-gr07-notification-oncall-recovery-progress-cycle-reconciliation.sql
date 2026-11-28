BEGIN;

-- P142: auditable reconciliation for the P141 cycle-outcome projection.
CREATE TABLE IF NOT EXISTS identity.notification_oncall_recovery_progress_cycle_reconciliation_audit (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id UUID NOT NULL,
  cycle_id UUID NOT NULL,
  finding_id UUID NOT NULL REFERENCES identity.notification_oncall_worker_health_findings(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN ('detected','repaired','orphan_projection','identity_collision')),
  mismatch JSONB NOT NULL DEFAULT '{}'::jsonb,
  before_snapshot JSONB,
  expected_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(run_id,cycle_id,action)
);

CREATE INDEX IF NOT EXISTS notification_oncall_cycle_reconcile_audit_run_idx
  ON identity.notification_oncall_recovery_progress_cycle_reconciliation_audit(run_id,created_at DESC);
CREATE INDEX IF NOT EXISTS notification_oncall_cycle_reconcile_audit_cycle_idx
  ON identity.notification_oncall_recovery_progress_cycle_reconciliation_audit(cycle_id,created_at DESC);

-- Serialize event projection writes and reconciliation for the same finding.
-- The worker uses pg_try_advisory_xact_lock(hashtext(finding_id::text),142).
CREATE OR REPLACE FUNCTION identity.lock_recovery_progress_cycle_projection()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.event_type IN (
    'recovery_progress_updated','recovery_progress_overdue','recovery_progress_escalated',
    'recovery_progress_escalation_acknowledged','recovery_progress_escalation_rejected',
    'recovery_progress_ack_overdue','recovery_progress_escalation_ack_overdue',
    'recovery_progress_escalation_unassigned','recovery_progress_escalation_exhausted',
    'recovery_progress_owner_reassigned','recovery_closure_verified','recovery_completed'
  ) THEN
    PERFORM pg_advisory_xact_lock(hashtext(NEW.finding_id::text),142);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS notification_oncall_recovery_progress_cycle_lock_trg
  ON identity.notification_oncall_worker_health_incident_events;
CREATE TRIGGER notification_oncall_recovery_progress_cycle_lock_trg
BEFORE INSERT ON identity.notification_oncall_worker_health_incident_events
FOR EACH ROW EXECUTE FUNCTION identity.lock_recovery_progress_cycle_projection();

CREATE OR REPLACE FUNCTION identity.prevent_recovery_cycle_reconciliation_audit_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'recovery cycle reconciliation audit is append-only' USING ERRCODE='55000';
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_recovery_cycle_reconcile_audit_immutable_trg
  ON identity.notification_oncall_recovery_progress_cycle_reconciliation_audit;
CREATE TRIGGER notification_oncall_recovery_cycle_reconcile_audit_immutable_trg
BEFORE UPDATE OR DELETE ON identity.notification_oncall_recovery_progress_cycle_reconciliation_audit
FOR EACH ROW EXECUTE FUNCTION identity.prevent_recovery_cycle_reconciliation_audit_mutation();
DROP TRIGGER IF EXISTS notification_oncall_recovery_cycle_reconcile_audit_no_truncate_trg
  ON identity.notification_oncall_recovery_progress_cycle_reconciliation_audit;
CREATE TRIGGER notification_oncall_recovery_cycle_reconcile_audit_no_truncate_trg
BEFORE TRUNCATE ON identity.notification_oncall_recovery_progress_cycle_reconciliation_audit
FOR EACH STATEMENT EXECUTE FUNCTION identity.prevent_recovery_cycle_reconciliation_audit_mutation();
REVOKE UPDATE, DELETE, TRUNCATE ON identity.notification_oncall_recovery_progress_cycle_reconciliation_audit FROM PUBLIC;

COMMENT ON TABLE identity.notification_oncall_recovery_progress_cycle_reconciliation_audit IS
  'P142 append-only audit of detected cycle projection drift, safe repairs, orphan projections and cycle identity collisions.';

COMMIT;

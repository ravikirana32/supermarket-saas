BEGIN;

-- P144: versioned policy governance and two-person, dry-run-bound apply approval.
ALTER TABLE identity.notification_oncall_cycle_reconciliation_policy
  ADD COLUMN IF NOT EXISTS policy_version INTEGER NOT NULL DEFAULT 1 CHECK (policy_version > 0),
  ADD COLUMN IF NOT EXISTS require_two_person_approval BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS approval_ttl_minutes INTEGER NOT NULL DEFAULT 30 CHECK (approval_ttl_minutes BETWEEN 5 AND 1440),
  ADD COLUMN IF NOT EXISTS approved_apply_request_id UUID;

DO $$
DECLARE v_constraint RECORD;
BEGIN
  FOR v_constraint IN
    SELECT conname FROM pg_constraint
    WHERE conrelid='identity.notification_oncall_cycle_reconciliation_operations_audit'::regclass
      AND contype='c' AND pg_get_constraintdef(oid) ILIKE '%event_type%'
  LOOP
    EXECUTE format('ALTER TABLE identity.notification_oncall_cycle_reconciliation_operations_audit DROP CONSTRAINT %I',v_constraint.conname);
  END LOOP;
END;
$$;
ALTER TABLE identity.notification_oncall_cycle_reconciliation_operations_audit
  ADD CONSTRAINT notification_oncall_cycle_reconcile_event_type_ck
  CHECK (event_type IN (
    'run_started','run_succeeded','run_failed','run_skipped','run_marked_stale',
    'policy_blocked_apply','health_warning','health_critical','policy_updated',
    'approval_requested','approval_approved','approval_rejected','approval_cancelled','approval_invalidated',
    'approval_expired','approval_consumed','apply_blocked_stale_findings'
  ));

CREATE TABLE IF NOT EXISTS identity.notification_oncall_cycle_reconciliation_apply_approvals (
  request_id UUID PRIMARY KEY,
  dry_run_run_id UUID NOT NULL REFERENCES identity.notification_oncall_cycle_reconciliation_runs(run_id) ON DELETE RESTRICT,
  findings_fingerprint TEXT NOT NULL CHECK (findings_fingerprint ~ '^[0-9a-f]{32}$'),
  expected_repair_count INTEGER NOT NULL CHECK (expected_repair_count BETWEEN 1 AND 1000000),
  requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  policy_version INTEGER NOT NULL CHECK (policy_version > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled','expired','stale','consumed')),
  approved_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
  approval_note TEXT,
  request_note TEXT NOT NULL CHECK (length(btrim(request_note)) BETWEEN 8 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  approved_at TIMESTAMPTZ,
  consumed_at TIMESTAMPTZ,
  CHECK ((status='approved' AND approved_by IS NOT NULL AND approved_at IS NOT NULL) OR status<>'approved'),
  CHECK ((status='consumed' AND consumed_at IS NOT NULL) OR status<>'consumed')
);
CREATE INDEX IF NOT EXISTS notification_oncall_cycle_reconcile_approval_status_idx
  ON identity.notification_oncall_cycle_reconciliation_apply_approvals(status,expires_at,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS notification_oncall_cycle_reconcile_approval_run_unique_idx
  ON identity.notification_oncall_cycle_reconciliation_apply_approvals(dry_run_run_id)
  WHERE status IN ('pending','approved');

ALTER TABLE identity.notification_oncall_cycle_reconciliation_policy
  DROP CONSTRAINT IF EXISTS notification_oncall_cycle_reconciliation_policy_approved_apply_fk;
ALTER TABLE identity.notification_oncall_cycle_reconciliation_policy
  ADD CONSTRAINT notification_oncall_cycle_reconciliation_policy_approved_apply_fk
  FOREIGN KEY (approved_apply_request_id)
  REFERENCES identity.notification_oncall_cycle_reconciliation_apply_approvals(request_id)
  ON DELETE RESTRICT;

CREATE OR REPLACE FUNCTION identity.prevent_oncall_cycle_reconciliation_approval_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    RAISE EXCEPTION 'cycle reconciliation approvals are retained' USING ERRCODE='55000';
  END IF;
  IF OLD.request_id IS DISTINCT FROM NEW.request_id
     OR OLD.dry_run_run_id IS DISTINCT FROM NEW.dry_run_run_id
     OR OLD.findings_fingerprint IS DISTINCT FROM NEW.findings_fingerprint
     OR OLD.expected_repair_count IS DISTINCT FROM NEW.expected_repair_count
     OR OLD.requested_by IS DISTINCT FROM NEW.requested_by
     OR OLD.policy_version IS DISTINCT FROM NEW.policy_version
     OR OLD.request_note IS DISTINCT FROM NEW.request_note
     OR OLD.created_at IS DISTINCT FROM NEW.created_at
     OR OLD.expires_at IS DISTINCT FROM NEW.expires_at THEN
    RAISE EXCEPTION 'cycle reconciliation approval evidence is immutable' USING ERRCODE='55000';
  END IF;
  IF NOT ((OLD.status='pending' AND NEW.status IN ('approved','rejected','cancelled','expired','stale'))
       OR (OLD.status='approved' AND NEW.status IN ('consumed','stale','expired','cancelled'))) THEN
    RAISE EXCEPTION 'invalid cycle reconciliation approval transition' USING ERRCODE='55000';
  END IF;
  IF NEW.status='approved' AND (NEW.approved_by IS NULL OR NEW.approved_at IS NULL OR length(btrim(COALESCE(NEW.approval_note,'')))<8) THEN
    RAISE EXCEPTION 'approval requires an operator and reason' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_cycle_reconcile_approval_guard_trg
  ON identity.notification_oncall_cycle_reconciliation_apply_approvals;
CREATE TRIGGER notification_oncall_cycle_reconcile_approval_guard_trg
BEFORE UPDATE OR DELETE ON identity.notification_oncall_cycle_reconciliation_apply_approvals
FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_cycle_reconciliation_approval_mutation();

CREATE OR REPLACE FUNCTION identity.audit_oncall_cycle_reconciliation_approval_change()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE v_event TEXT; v_two_person BOOLEAN;
BEGIN
  v_event := CASE NEW.status
    WHEN 'pending' THEN 'approval_requested'
    WHEN 'approved' THEN 'approval_approved'
    WHEN 'rejected' THEN 'approval_rejected'
    WHEN 'cancelled' THEN 'approval_cancelled'
    WHEN 'expired' THEN 'approval_expired'
    WHEN 'stale' THEN 'approval_invalidated'
    WHEN 'consumed' THEN 'approval_consumed'
  END;
  IF NEW.status='approved' THEN
    SELECT require_two_person_approval INTO v_two_person FROM identity.notification_oncall_cycle_reconciliation_policy WHERE singleton=true;
    IF COALESCE(v_two_person,true) AND NEW.approved_by=NEW.requested_by THEN
      RAISE EXCEPTION 'two-person approval requires a distinct second operator' USING ERRCODE='23514';
    END IF;
  END IF;
  INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details)
  VALUES(NEW.dry_run_run_id,v_event,jsonb_build_object(
    'requestId',NEW.request_id,'dryRunRunId',NEW.dry_run_run_id,
    'expectedRepairCount',NEW.expected_repair_count,'requestedBy',NEW.requested_by,
    'approvedBy',NEW.approved_by,'status',NEW.status,'policyVersion',NEW.policy_version,
    'requestNote',NEW.request_note,'approvalNote',NEW.approval_note,
    'expiresAt',NEW.expires_at,'approvedAt',NEW.approved_at,'consumedAt',NEW.consumed_at
  ));
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_cycle_reconcile_approval_audit_trg
  ON identity.notification_oncall_cycle_reconciliation_apply_approvals;
CREATE TRIGGER notification_oncall_cycle_reconcile_approval_audit_trg
AFTER INSERT OR UPDATE ON identity.notification_oncall_cycle_reconciliation_apply_approvals
FOR EACH ROW EXECUTE FUNCTION identity.audit_oncall_cycle_reconciliation_approval_change();

COMMENT ON TABLE identity.notification_oncall_cycle_reconciliation_apply_approvals IS
  'P144 immutable dry-run-bound approval evidence; production apply requires a recorded approval and matching fresh findings fingerprint. Distinct operator is policy controlled.';
COMMENT ON COLUMN identity.notification_oncall_cycle_reconciliation_policy.require_two_person_approval IS
  'P144 requires a distinct second platform operator to approve each apply request.';
COMMENT ON COLUMN identity.notification_oncall_cycle_reconciliation_policy.approved_apply_request_id IS
  'P144 single approved apply request consumed by the scheduler only after fresh dry-run fingerprint and repair-count match.';

COMMIT;

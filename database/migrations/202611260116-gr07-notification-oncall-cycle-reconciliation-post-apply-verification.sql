BEGIN;

-- P145: durable post-apply verification results and operator recovery reviews.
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
    'approval_expired','approval_consumed','apply_blocked_stale_findings',
    'post_apply_verification_started','post_apply_verification_completed','post_apply_verification_failed',
    'repair_outcome_reviewed'
  ));

CREATE TABLE IF NOT EXISTS identity.notification_oncall_cycle_reconciliation_repair_outcomes (
  apply_run_id UUID PRIMARY KEY REFERENCES identity.notification_oncall_cycle_reconciliation_runs(run_id) ON DELETE RESTRICT,
  approval_request_id UUID NOT NULL REFERENCES identity.notification_oncall_cycle_reconciliation_apply_approvals(request_id) ON DELETE RESTRICT,
  verification_run_id UUID NOT NULL REFERENCES identity.notification_oncall_cycle_reconciliation_runs(run_id) ON DELETE RESTRICT,
  outcome TEXT NOT NULL CHECK (outcome IN ('verified','partial','failed')),
  approved_repair_count INTEGER NOT NULL CHECK (approved_repair_count BETWEEN 1 AND 1000000),
  repaired_count INTEGER NOT NULL CHECK (repaired_count BETWEEN 0 AND 1000000),
  residual_missing_count INTEGER NOT NULL DEFAULT 0 CHECK (residual_missing_count>=0),
  residual_drifted_count INTEGER NOT NULL DEFAULT 0 CHECK (residual_drifted_count>=0),
  residual_orphan_count INTEGER NOT NULL DEFAULT 0 CHECK (residual_orphan_count>=0),
  residual_identity_collision_count INTEGER NOT NULL DEFAULT 0 CHECK (residual_identity_collision_count>=0),
  approved_findings_fingerprint TEXT NOT NULL CHECK (approved_findings_fingerprint ~ '^[0-9a-f]{32}$'),
  post_verification_fingerprint TEXT NOT NULL CHECK (post_verification_fingerprint ~ '^[0-9a-f]{32}$'),
  apply_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  verification_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_code TEXT,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (outcome<>'verified' OR (
    approved_repair_count=repaired_count AND residual_missing_count=0 AND residual_drifted_count=0
    AND residual_orphan_count=0 AND residual_identity_collision_count=0 AND error_code IS NULL
  )),
  CHECK (outcome<>'failed' OR error_code IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS notification_oncall_cycle_repair_outcomes_recent_idx
  ON identity.notification_oncall_cycle_reconciliation_repair_outcomes(verified_at DESC);
CREATE INDEX IF NOT EXISTS notification_oncall_cycle_repair_outcomes_status_idx
  ON identity.notification_oncall_cycle_reconciliation_repair_outcomes(outcome,verified_at DESC);

CREATE TABLE IF NOT EXISTS identity.notification_oncall_cycle_reconciliation_repair_reviews (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  apply_run_id UUID NOT NULL REFERENCES identity.notification_oncall_cycle_reconciliation_repair_outcomes(apply_run_id) ON DELETE RESTRICT,
  actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN ('acknowledge','request_followup_dry_run','manual_repair_required')),
  note TEXT NOT NULL CHECK (length(btrim(note)) BETWEEN 8 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_oncall_cycle_repair_reviews_run_idx
  ON identity.notification_oncall_cycle_reconciliation_repair_reviews(apply_run_id,created_at DESC,id DESC);

CREATE OR REPLACE FUNCTION identity.prevent_oncall_cycle_repair_outcome_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'cycle reconciliation repair outcomes are immutable' USING ERRCODE='55000';
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_cycle_repair_outcome_immutable_trg
  ON identity.notification_oncall_cycle_reconciliation_repair_outcomes;
CREATE TRIGGER notification_oncall_cycle_repair_outcome_immutable_trg
BEFORE UPDATE OR DELETE ON identity.notification_oncall_cycle_reconciliation_repair_outcomes
FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_cycle_repair_outcome_mutation();
DROP TRIGGER IF EXISTS notification_oncall_cycle_repair_outcome_no_truncate_trg
  ON identity.notification_oncall_cycle_reconciliation_repair_outcomes;
CREATE TRIGGER notification_oncall_cycle_repair_outcome_no_truncate_trg
BEFORE TRUNCATE ON identity.notification_oncall_cycle_reconciliation_repair_outcomes
FOR EACH STATEMENT EXECUTE FUNCTION identity.prevent_oncall_cycle_repair_outcome_mutation();

CREATE OR REPLACE FUNCTION identity.prevent_oncall_cycle_repair_review_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'cycle reconciliation repair reviews are append-only' USING ERRCODE='55000';
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_cycle_repair_review_immutable_trg
  ON identity.notification_oncall_cycle_reconciliation_repair_reviews;
CREATE TRIGGER notification_oncall_cycle_repair_review_immutable_trg
BEFORE UPDATE OR DELETE ON identity.notification_oncall_cycle_reconciliation_repair_reviews
FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_cycle_repair_review_mutation();
DROP TRIGGER IF EXISTS notification_oncall_cycle_repair_review_no_truncate_trg
  ON identity.notification_oncall_cycle_reconciliation_repair_reviews;
CREATE TRIGGER notification_oncall_cycle_repair_review_no_truncate_trg
BEFORE TRUNCATE ON identity.notification_oncall_cycle_reconciliation_repair_reviews
FOR EACH STATEMENT EXECUTE FUNCTION identity.prevent_oncall_cycle_repair_review_mutation();

REVOKE UPDATE, DELETE, TRUNCATE ON identity.notification_oncall_cycle_reconciliation_repair_outcomes FROM PUBLIC;
REVOKE UPDATE, DELETE, TRUNCATE ON identity.notification_oncall_cycle_reconciliation_repair_reviews FROM PUBLIC;

COMMENT ON TABLE identity.notification_oncall_cycle_reconciliation_repair_outcomes IS
  'P145 immutable post-apply verification ledger; an apply is verified only when the approved repair count matches and no residual missing, drifted, orphaned or colliding projections remain.';
COMMENT ON TABLE identity.notification_oncall_cycle_reconciliation_repair_reviews IS
  'P145 append-only operator review and recovery actions for partial or failed post-apply repair outcomes.';

COMMIT;

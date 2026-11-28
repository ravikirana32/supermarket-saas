BEGIN;

-- P146: durable per-outcome follow-up execution queue and discrepancy closure governance.
ALTER TABLE identity.notification_oncall_cycle_reconciliation_operations_audit
  DROP CONSTRAINT IF EXISTS notification_oncall_cycle_reconcile_event_type_ck;
ALTER TABLE identity.notification_oncall_cycle_reconciliation_operations_audit
  ADD CONSTRAINT notification_oncall_cycle_reconcile_event_type_ck
  CHECK (event_type IN (
    'run_started','run_succeeded','run_failed','run_skipped','run_marked_stale',
    'policy_blocked_apply','health_warning','health_critical','policy_updated',
    'approval_requested','approval_approved','approval_rejected','approval_cancelled','approval_invalidated',
    'approval_expired','approval_consumed','apply_blocked_stale_findings',
    'post_apply_verification_started','post_apply_verification_completed','post_apply_verification_failed',
    'repair_outcome_reviewed','followup_queued','followup_started','followup_completed','followup_failed',
    'discrepancy_case_opened','discrepancy_case_closed'
  ));

CREATE TABLE IF NOT EXISTS identity.notification_oncall_reconciliation_followup_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  apply_run_id UUID NOT NULL REFERENCES identity.notification_oncall_cycle_reconciliation_repair_outcomes(apply_run_id) ON DELETE RESTRICT,
  review_id BIGINT NOT NULL REFERENCES identity.notification_oncall_cycle_reconciliation_repair_reviews(id) ON DELETE RESTRICT,
  requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processing','completed','failed','cancelled')),
  queued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  scheduler_run_id UUID REFERENCES identity.notification_oncall_cycle_reconciliation_runs(run_id) ON DELETE RESTRICT,
  error_code TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((status IN ('queued','cancelled') AND started_at IS NULL) OR status NOT IN ('queued','cancelled')),
  CHECK ((status IN ('completed','failed','cancelled') AND completed_at IS NOT NULL) OR status NOT IN ('completed','failed','cancelled'))
);
CREATE UNIQUE INDEX IF NOT EXISTS notification_oncall_followup_one_active_per_apply_uq
  ON identity.notification_oncall_reconciliation_followup_queue(apply_run_id)
  WHERE status IN ('queued','processing');
CREATE INDEX IF NOT EXISTS notification_oncall_followup_queue_order_idx
  ON identity.notification_oncall_reconciliation_followup_queue(status,queued_at,id);

CREATE TABLE IF NOT EXISTS identity.notification_oncall_reconciliation_discrepancy_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  apply_run_id UUID NOT NULL REFERENCES identity.notification_oncall_cycle_reconciliation_repair_outcomes(apply_run_id) ON DELETE RESTRICT,
  verification_run_id UUID NOT NULL REFERENCES identity.notification_oncall_cycle_reconciliation_runs(run_id) ON DELETE RESTRICT,
  discrepancy_type TEXT NOT NULL CHECK (discrepancy_type IN ('missing','drifted','orphaned','identity_collision')),
  detected_count INTEGER NOT NULL CHECK (detected_count > 0),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ,
  closed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
  closure_note TEXT,
  UNIQUE(apply_run_id,discrepancy_type),
  CHECK ((status='open' AND closed_at IS NULL AND closed_by IS NULL AND closure_note IS NULL)
      OR (status='closed' AND closed_at IS NOT NULL AND closed_by IS NOT NULL AND length(btrim(closure_note)) BETWEEN 8 AND 500))
);
CREATE INDEX IF NOT EXISTS notification_oncall_discrepancy_open_idx
  ON identity.notification_oncall_reconciliation_discrepancy_cases(status,opened_at DESC);

CREATE TABLE IF NOT EXISTS identity.notification_oncall_reconciliation_discrepancy_closure_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  discrepancy_case_id UUID NOT NULL REFERENCES identity.notification_oncall_reconciliation_discrepancy_cases(id) ON DELETE RESTRICT,
  actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN ('closed')),
  note TEXT NOT NULL CHECK (length(btrim(note)) BETWEEN 8 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_oncall_discrepancy_closure_history_idx
  ON identity.notification_oncall_reconciliation_discrepancy_closure_events(discrepancy_case_id,created_at DESC);

CREATE OR REPLACE FUNCTION identity.prevent_oncall_discrepancy_closure_event_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'discrepancy closure events are append-only' USING ERRCODE='55000';
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_discrepancy_closure_event_immutable_trg
  ON identity.notification_oncall_reconciliation_discrepancy_closure_events;
CREATE TRIGGER notification_oncall_discrepancy_closure_event_immutable_trg
BEFORE UPDATE OR DELETE ON identity.notification_oncall_reconciliation_discrepancy_closure_events
FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_discrepancy_closure_event_mutation();
DROP TRIGGER IF EXISTS notification_oncall_discrepancy_closure_event_no_truncate_trg
  ON identity.notification_oncall_reconciliation_discrepancy_closure_events;
CREATE TRIGGER notification_oncall_discrepancy_closure_event_no_truncate_trg
BEFORE TRUNCATE ON identity.notification_oncall_reconciliation_discrepancy_closure_events
FOR EACH STATEMENT EXECUTE FUNCTION identity.prevent_oncall_discrepancy_closure_event_mutation();

REVOKE UPDATE, DELETE, TRUNCATE ON identity.notification_oncall_reconciliation_followup_queue FROM PUBLIC;
REVOKE DELETE, TRUNCATE ON identity.notification_oncall_reconciliation_discrepancy_cases FROM PUBLIC;
REVOKE UPDATE, DELETE, TRUNCATE ON identity.notification_oncall_reconciliation_discrepancy_closure_events FROM PUBLIC;

COMMENT ON TABLE identity.notification_oncall_reconciliation_followup_queue IS
  'P146 durable, deduplicated follow-up dry-run requests correlated to their originating repair outcome and scheduler execution.';
COMMENT ON TABLE identity.notification_oncall_reconciliation_discrepancy_cases IS
  'P146 discrepancy cases opened from immutable post-apply outcome counts and explicitly closed by an authorized operator.';
COMMENT ON TABLE identity.notification_oncall_reconciliation_discrepancy_closure_events IS
  'P146 append-only evidence of operator discrepancy closure decisions.';

COMMIT;

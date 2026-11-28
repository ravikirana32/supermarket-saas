BEGIN;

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
    'discrepancy_case_opened','discrepancy_case_closed',
    'verification_attempt_started','verification_attempt_completed','verification_attempt_failed',
    'verification_attempt_interrupted','verification_retry_requested','verification_retry_completed',
    'verification_retry_failed','verification_evidence_mismatch'
  ));

CREATE TABLE IF NOT EXISTS identity.notification_oncall_reconciliation_verification_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  apply_run_id UUID NOT NULL REFERENCES identity.notification_oncall_cycle_reconciliation_runs(run_id) ON DELETE RESTRICT,
  approval_request_id UUID NOT NULL REFERENCES identity.notification_oncall_cycle_reconciliation_apply_approvals(request_id) ON DELETE RESTRICT,
  scheduler_run_id UUID NOT NULL REFERENCES identity.notification_oncall_cycle_reconciliation_runs(run_id) ON DELETE RESTRICT,
  verification_run_id UUID REFERENCES identity.notification_oncall_cycle_reconciliation_runs(run_id) ON DELETE RESTRICT,
  attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','succeeded','failed','interrupted')),
  retry_requested_at TIMESTAMPTZ,
  retry_requested_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
  approved_findings_fingerprint TEXT NOT NULL,
  verification_findings_fingerprint TEXT,
  evidence_sha256 TEXT CHECK (evidence_sha256 IS NULL OR evidence_sha256 ~ '^[0-9a-f]{64}$'),
  apply_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  verification_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_code TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(apply_run_id,attempt_number),
  CHECK ((retry_requested_at IS NULL AND retry_requested_by IS NULL) OR (retry_requested_at IS NOT NULL AND retry_requested_by IS NOT NULL)),
  CHECK ((status='running' AND completed_at IS NULL) OR (status<>'running' AND completed_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS notification_oncall_verification_attempt_one_running_uq
  ON identity.notification_oncall_reconciliation_verification_attempts(apply_run_id) WHERE status='running';
CREATE INDEX IF NOT EXISTS notification_oncall_verification_attempt_retry_idx
  ON identity.notification_oncall_reconciliation_verification_attempts(status,retry_requested_at,created_at)
  WHERE status IN ('failed','interrupted');

CREATE TABLE IF NOT EXISTS identity.notification_oncall_reconciliation_verification_attempt_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  attempt_id UUID NOT NULL REFERENCES identity.notification_oncall_reconciliation_verification_attempts(id) ON DELETE RESTRICT,
  apply_run_id UUID NOT NULL REFERENCES identity.notification_oncall_cycle_reconciliation_runs(run_id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL CHECK (event_type IN ('started','succeeded','failed','interrupted','retry_requested','retry_completed','retry_failed','evidence_mismatch')),
  actor_user_id UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_oncall_verification_attempt_events_history_idx
  ON identity.notification_oncall_reconciliation_verification_attempt_events(attempt_id,created_at DESC);

CREATE OR REPLACE FUNCTION identity.prevent_oncall_verification_attempt_event_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'verification attempt events are append-only' USING ERRCODE='55000';
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_verification_attempt_event_immutable_trg
 ON identity.notification_oncall_reconciliation_verification_attempt_events;
CREATE TRIGGER notification_oncall_verification_attempt_event_immutable_trg
BEFORE UPDATE OR DELETE ON identity.notification_oncall_reconciliation_verification_attempt_events
FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_verification_attempt_event_mutation();
DROP TRIGGER IF EXISTS notification_oncall_verification_attempt_event_no_truncate_trg
 ON identity.notification_oncall_reconciliation_verification_attempt_events;
CREATE TRIGGER notification_oncall_verification_attempt_event_no_truncate_trg
BEFORE TRUNCATE ON identity.notification_oncall_reconciliation_verification_attempt_events
FOR EACH STATEMENT EXECUTE FUNCTION identity.prevent_oncall_verification_attempt_event_mutation();

REVOKE UPDATE, DELETE, TRUNCATE ON identity.notification_oncall_reconciliation_verification_attempt_events FROM PUBLIC;
REVOKE DELETE, TRUNCATE ON identity.notification_oncall_reconciliation_verification_attempts FROM PUBLIC;

COMMENT ON TABLE identity.notification_oncall_reconciliation_verification_attempts IS
 'P147 durable post-apply verification attempts, evidence digests, interruption recovery and operator-authorized read-only retries.';
COMMENT ON TABLE identity.notification_oncall_reconciliation_verification_attempt_events IS
 'P147 append-only verification attempt lifecycle and evidence integrity audit.';

COMMIT;

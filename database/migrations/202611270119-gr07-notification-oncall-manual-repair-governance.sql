BEGIN;

-- P148: governed manual repair work queue for P146 discrepancy cases.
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
    'verification_retry_failed','verification_evidence_mismatch',
    'manual_repair_created','manual_repair_assigned','manual_repair_transitioned',
    'manual_repair_evidence_added','manual_repair_reviewed','manual_repair_overdue'
  ));

CREATE TABLE IF NOT EXISTS identity.notification_oncall_manual_repair_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  discrepancy_case_id UUID NOT NULL REFERENCES identity.notification_oncall_reconciliation_discrepancy_cases(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','assigned','in_progress','pending_verification','verified','rejected','cancelled')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','critical')),
  summary TEXT NOT NULL CHECK (length(btrim(summary)) BETWEEN 8 AND 500),
  remediation_plan TEXT NOT NULL CHECK (length(btrim(remediation_plan)) BETWEEN 8 AND 4000),
  assigned_to UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
  assigned_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
  assigned_at TIMESTAMPTZ,
  due_at TIMESTAMPTZ NOT NULL,
  started_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ,
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
  rejected_at TIMESTAMPTZ,
  rejected_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
  review_note TEXT,
  created_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((assigned_to IS NULL AND assigned_by IS NULL AND assigned_at IS NULL)
      OR (assigned_to IS NOT NULL AND assigned_by IS NOT NULL AND assigned_at IS NOT NULL)),
  CHECK ((status='verified' AND verified_at IS NOT NULL AND verified_by IS NOT NULL)
      OR status<>'verified'),
  CHECK (verified_by IS NULL OR verified_by IS DISTINCT FROM assigned_to),
  CHECK ((status='rejected' AND rejected_at IS NOT NULL AND rejected_by IS NOT NULL)
      OR status<>'rejected')
);
CREATE UNIQUE INDEX IF NOT EXISTS notification_oncall_manual_repair_one_active_case_uq
 ON identity.notification_oncall_manual_repair_tasks(discrepancy_case_id)
 WHERE status IN ('queued','assigned','in_progress','pending_verification');
CREATE INDEX IF NOT EXISTS notification_oncall_manual_repair_queue_idx
 ON identity.notification_oncall_manual_repair_tasks(status,priority,due_at,created_at);
CREATE INDEX IF NOT EXISTS notification_oncall_manual_repair_owner_idx
 ON identity.notification_oncall_manual_repair_tasks(assigned_to,status,due_at);

CREATE TABLE IF NOT EXISTS identity.notification_oncall_manual_repair_events (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 task_id UUID NOT NULL REFERENCES identity.notification_oncall_manual_repair_tasks(id) ON DELETE RESTRICT,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type TEXT NOT NULL CHECK (event_type IN
  ('created','assigned','reassigned','in_progress','pending_verification','verified','rejected','cancelled','overdue')),
 from_status TEXT,
 to_status TEXT,
 note TEXT CHECK (note IS NULL OR length(btrim(note)) BETWEEN 4 AND 1000),
 details JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_oncall_manual_repair_events_history_idx
 ON identity.notification_oncall_manual_repair_events(task_id,created_at DESC,id DESC);

CREATE TABLE IF NOT EXISTS identity.notification_oncall_manual_repair_evidence (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 task_id UUID NOT NULL REFERENCES identity.notification_oncall_manual_repair_tasks(id) ON DELETE RESTRICT,
 added_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 evidence_type TEXT NOT NULL CHECK (evidence_type IN ('note','log_reference','file_reference','change_reference','verification_reference')),
 title TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 3 AND 200),
 reference_uri TEXT,
 description TEXT NOT NULL CHECK (length(btrim(description)) BETWEEN 8 AND 2000),
 content_sha256 TEXT CHECK (content_sha256 IS NULL OR content_sha256 ~ '^[0-9a-f]{64}$'),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK (reference_uri IS NULL OR length(reference_uri) <= 2048)
);
CREATE INDEX IF NOT EXISTS notification_oncall_manual_repair_evidence_idx
 ON identity.notification_oncall_manual_repair_evidence(task_id,created_at DESC);

CREATE OR REPLACE FUNCTION identity.prevent_oncall_manual_repair_history_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'manual repair history and evidence are append-only' USING ERRCODE='55000';
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_manual_repair_events_immutable_trg
 ON identity.notification_oncall_manual_repair_events;
CREATE TRIGGER notification_oncall_manual_repair_events_immutable_trg
BEFORE UPDATE OR DELETE ON identity.notification_oncall_manual_repair_events
FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_manual_repair_history_mutation();
DROP TRIGGER IF EXISTS notification_oncall_manual_repair_evidence_immutable_trg
 ON identity.notification_oncall_manual_repair_evidence;
CREATE TRIGGER notification_oncall_manual_repair_evidence_immutable_trg
BEFORE UPDATE OR DELETE ON identity.notification_oncall_manual_repair_evidence
FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_manual_repair_history_mutation();
DROP TRIGGER IF EXISTS notification_oncall_manual_repair_events_no_truncate_trg
 ON identity.notification_oncall_manual_repair_events;
CREATE TRIGGER notification_oncall_manual_repair_events_no_truncate_trg
BEFORE TRUNCATE ON identity.notification_oncall_manual_repair_events
FOR EACH STATEMENT EXECUTE FUNCTION identity.prevent_oncall_manual_repair_history_mutation();

REVOKE UPDATE, DELETE, TRUNCATE ON identity.notification_oncall_manual_repair_events FROM PUBLIC;
REVOKE UPDATE, DELETE, TRUNCATE ON identity.notification_oncall_manual_repair_evidence FROM PUBLIC;
REVOKE DELETE, TRUNCATE ON identity.notification_oncall_manual_repair_tasks FROM PUBLIC;

COMMENT ON TABLE identity.notification_oncall_manual_repair_tasks IS
 'P148 manual repair work queue with unique active task per discrepancy, SLA deadline and independent verifier separation of duties.';
COMMENT ON TABLE identity.notification_oncall_manual_repair_events IS
 'P148 append-only operator assignment, workflow, SLA and independent review history.';
COMMENT ON TABLE identity.notification_oncall_manual_repair_evidence IS
 'P148 append-only evidence metadata and optional SHA-256 references; binary files remain in approved storage.';

COMMIT;

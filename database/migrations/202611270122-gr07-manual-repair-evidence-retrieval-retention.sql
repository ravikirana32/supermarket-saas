BEGIN;

CREATE TABLE IF NOT EXISTS identity.notification_oncall_manual_repair_evidence_retention_policies (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  policy_code TEXT NOT NULL UNIQUE,
  retention_days INTEGER NOT NULL CHECK (retention_days BETWEEN 1 AND 36500),
  effective_from TIMESTAMPTZ NOT NULL DEFAULT now(),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  note TEXT NOT NULL CHECK (length(btrim(note)) BETWEEN 8 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS notification_oncall_evidence_one_active_retention_policy_idx
 ON identity.notification_oncall_manual_repair_evidence_retention_policies(active) WHERE active;

CREATE TABLE IF NOT EXISTS identity.notification_oncall_manual_repair_evidence_verification_runs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  evidence_id UUID NOT NULL REFERENCES identity.notification_oncall_manual_repair_evidence(id) ON DELETE RESTRICT,
  task_id UUID NOT NULL REFERENCES identity.notification_oncall_manual_repair_tasks(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('verified','missing','mismatch','unavailable','not_configured')),
  expected_sha256 TEXT NOT NULL CHECK (expected_sha256 ~ '^[a-f0-9]{64}$'),
  actual_sha256 TEXT CHECK (actual_sha256 IS NULL OR actual_sha256 ~ '^[a-f0-9]{64}$'),
  actual_size_bytes BIGINT CHECK (actual_size_bytes IS NULL OR actual_size_bytes >= 0),
  provider_request_id TEXT,
  error_code TEXT,
  checked_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (status='verified' AND actual_sha256=expected_sha256 AND actual_size_bytes > 0 AND error_code IS NULL)
    OR status <> 'verified'
  )
);
CREATE INDEX IF NOT EXISTS notification_oncall_evidence_verification_history_idx
 ON identity.notification_oncall_manual_repair_evidence_verification_runs(evidence_id,checked_at DESC,id DESC);

CREATE TABLE IF NOT EXISTS identity.notification_oncall_manual_repair_evidence_deletion_requests (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  evidence_id UUID NOT NULL REFERENCES identity.notification_oncall_manual_repair_evidence(id) ON DELETE RESTRICT,
  task_id UUID NOT NULL REFERENCES identity.notification_oncall_manual_repair_tasks(id) ON DELETE RESTRICT,
  requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL CHECK (length(btrim(reason)) BETWEEN 12 AND 1000),
  status TEXT NOT NULL CHECK (status IN ('pending_approval','approved','rejected','blocked_legal_hold','awaiting_provider','deleted','failed')),
  approved_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
  second_approved_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
  provider_request_id TEXT,
  provider_result_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  CHECK (approved_by IS NULL OR approved_by <> requested_by),
  CHECK (second_approved_by IS NULL OR (second_approved_by <> requested_by AND second_approved_by <> approved_by)),
  CHECK ((status IN ('deleted','failed','rejected','blocked_legal_hold','awaiting_provider') AND resolved_at IS NOT NULL)
      OR (status IN ('pending_approval','approved') AND resolved_at IS NULL))
);
CREATE INDEX IF NOT EXISTS notification_oncall_evidence_deletion_queue_idx
 ON identity.notification_oncall_manual_repair_evidence_deletion_requests(status,created_at,id);

CREATE TABLE IF NOT EXISTS identity.notification_oncall_manual_repair_evidence_deletion_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id BIGINT NOT NULL REFERENCES identity.notification_oncall_manual_repair_evidence_deletion_requests(id) ON DELETE RESTRICT,
  evidence_id UUID NOT NULL REFERENCES identity.notification_oncall_manual_repair_evidence(id) ON DELETE RESTRICT,
  actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL CHECK (event_type IN
    ('requested','approved','second_approved','rejected','legal_hold_blocked','provider_unconfigured',
     'provider_delete_attempted','provider_deleted','provider_delete_failed')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_oncall_evidence_deletion_event_history_idx
 ON identity.notification_oncall_manual_repair_evidence_deletion_events(request_id,created_at,id);

CREATE OR REPLACE FUNCTION identity.prevent_oncall_manual_repair_evidence_p152_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'manual repair evidence P152 audit history is append-only' USING ERRCODE='55000';
END;
$$;
DO $$
DECLARE tbl TEXT;
BEGIN
 FOREACH tbl IN ARRAY ARRAY[
  'notification_oncall_manual_repair_evidence_verification_runs',
  'notification_oncall_manual_repair_evidence_deletion_events'
 ] LOOP
  EXECUTE format('DROP TRIGGER IF EXISTS %I ON identity.%I',tbl||'_immutable_trg',tbl);
  EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON identity.%I FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_manual_repair_evidence_p152_mutation()',tbl||'_immutable_trg',tbl);
 END LOOP;
END $$;
REVOKE UPDATE,DELETE,TRUNCATE ON identity.notification_oncall_manual_repair_evidence_verification_runs FROM PUBLIC;
REVOKE UPDATE,DELETE,TRUNCATE ON identity.notification_oncall_manual_repair_evidence_deletion_events FROM PUBLIC;

COMMENT ON TABLE identity.notification_oncall_manual_repair_evidence_verification_runs IS
 'P152 immutable retrieval verification attempts; verified means provider bytes were retrieved and independently SHA-256 hashed.';
COMMENT ON TABLE identity.notification_oncall_manual_repair_evidence_deletion_requests IS
 'P152 governed deletion workflow. Evidence rows and objects are retained unless an approved provider deletion succeeds.';
COMMENT ON TABLE identity.notification_oncall_manual_repair_evidence_deletion_events IS
 'P152 append-only evidence deletion approval and provider execution audit trail.';

COMMIT;

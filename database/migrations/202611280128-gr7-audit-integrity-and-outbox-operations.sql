BEGIN;

ALTER TABLE identity.evidence_audit_delivery_outbox
  ADD COLUMN IF NOT EXISTS dead_lettered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS operator_requeue_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_operator_actor_id TEXT,
  ADD COLUMN IF NOT EXISTS last_operator_reason TEXT,
  ADD COLUMN IF NOT EXISTS last_operator_command_id TEXT,
  ADD COLUMN IF NOT EXISTS last_operator_action_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS evidence_audit_outbox_dead_letter_idx
  ON identity.evidence_audit_delivery_outbox(tenant_id, created_at DESC)
  WHERE status = 'dead_letter';

CREATE OR REPLACE FUNCTION identity.stamp_evidence_audit_outbox_dead_letter()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'dead_letter' AND OLD.status IS DISTINCT FROM 'dead_letter' THEN
    NEW.dead_lettered_at := COALESCE(NEW.dead_lettered_at, now());
  ELSIF OLD.status = 'dead_letter' AND NEW.status <> 'dead_letter' THEN
    NEW.dead_lettered_at := NULL;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS evidence_audit_outbox_dead_letter_stamp ON identity.evidence_audit_delivery_outbox;
CREATE TRIGGER evidence_audit_outbox_dead_letter_stamp
BEFORE UPDATE OF status ON identity.evidence_audit_delivery_outbox
FOR EACH ROW EXECUTE FUNCTION identity.stamp_evidence_audit_outbox_dead_letter();

CREATE TABLE IF NOT EXISTS identity.evidence_audit_integrity_schedules (
  tenant_id UUID PRIMARY KEY REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  interval_seconds INTEGER NOT NULL DEFAULT 900 CHECK (interval_seconds BETWEEN 60 AND 604800),
  next_check_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_started_at TIMESTAMPTZ,
  last_completed_at TIMESTAMPTZ,
  lease_owner TEXT,
  lease_expires_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((lease_owner IS NULL AND lease_expires_at IS NULL) OR (lease_owner IS NOT NULL AND lease_expires_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS evidence_audit_integrity_schedule_due_idx
  ON identity.evidence_audit_integrity_schedules(next_check_at, tenant_id)
  WHERE enabled = TRUE;

CREATE TABLE IF NOT EXISTS identity.evidence_audit_integrity_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  status VARCHAR(16) NOT NULL CHECK (status IN ('HEALTHY','DEGRADED','FAILED','NOT_OBSERVED')),
  started_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  checked_sequence BIGINT NOT NULL DEFAULT 0 CHECK (checked_sequence >= 0),
  observed_event_count BIGINT NOT NULL DEFAULT 0 CHECK (observed_event_count >= 0),
  expected_next_sequence BIGINT,
  observed_head_hash CHAR(64),
  discrepancy_count INTEGER NOT NULL DEFAULT 0 CHECK (discrepancy_count >= 0),
  verifier_version VARCHAR(32) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id,id),
  CHECK (completed_at IS NULL OR completed_at >= started_at),
  CHECK (observed_head_hash IS NULL OR observed_head_hash ~ '^[0-9a-f]{64}$')
);

CREATE INDEX IF NOT EXISTS evidence_audit_integrity_runs_recent_idx
  ON identity.evidence_audit_integrity_runs(tenant_id, started_at DESC);

CREATE TABLE IF NOT EXISTS identity.evidence_audit_integrity_discrepancies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  run_id UUID NOT NULL,
  sequence BIGINT,
  reason_code VARCHAR(80) NOT NULL,
  expected_value JSONB,
  observed_value JSONB,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (tenant_id,run_id)
    REFERENCES identity.evidence_audit_integrity_runs(tenant_id,id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS evidence_audit_integrity_discrepancy_run_idx
  ON identity.evidence_audit_integrity_discrepancies(tenant_id,run_id,detected_at);

CREATE TABLE IF NOT EXISTS identity.evidence_audit_cleanup_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  upload_intent_id UUID NOT NULL,
  object_key TEXT NOT NULL,
  expected_sha256 CHAR(64) NOT NULL CHECK (expected_sha256 ~ '^[0-9a-f]{64}$'),
  expected_bytes BIGINT NOT NULL CHECK (expected_bytes > 0),
  provider_version_id TEXT,
  requested_by TEXT NOT NULL,
  request_reason TEXT NOT NULL CHECK (length(btrim(request_reason)) >= 12),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  status VARCHAR(16) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING','APPROVED','REJECTED','EXECUTED','EXPIRED','REVOKED')),
  approved_by TEXT,
  approved_at TIMESTAMPTZ,
  approval_expires_at TIMESTAMPTZ NOT NULL,
  legal_hold_checked BOOLEAN NOT NULL DEFAULT FALSE,
  retention_checked_at TIMESTAMPTZ,
  executed_by TEXT,
  executed_at TIMESTAMPTZ,
  result_code VARCHAR(80),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id,id),
  CHECK (approved_by IS NULL OR approved_by <> requested_by),
  CHECK (executed_by IS NULL OR (executed_by <> requested_by AND executed_by <> approved_by)),
  CHECK ((status='APPROVED' AND approved_by IS NOT NULL AND approved_at IS NOT NULL)
      OR status<>'APPROVED'),
  CHECK ((status='EXECUTED' AND executed_by IS NOT NULL AND executed_at IS NOT NULL)
      OR status<>'EXECUTED')
);

CREATE INDEX IF NOT EXISTS evidence_audit_cleanup_approval_queue_idx
  ON identity.evidence_audit_cleanup_approvals(tenant_id,status,requested_at DESC);

CREATE TABLE IF NOT EXISTS identity.evidence_audit_cleanup_approval_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  approval_id UUID NOT NULL,
  action VARCHAR(24) NOT NULL CHECK (action IN ('REQUESTED','APPROVED','REJECTED','REVOKED','EXPIRED','EXECUTION_AUTHORIZED','EXECUTED','EXECUTION_BLOCKED')),
  actor_id TEXT NOT NULL,
  reason_code VARCHAR(100) NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  FOREIGN KEY (tenant_id,approval_id)
    REFERENCES identity.evidence_audit_cleanup_approvals(tenant_id,id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS evidence_audit_cleanup_approval_events_idx
  ON identity.evidence_audit_cleanup_approval_events(tenant_id,approval_id,occurred_at);

CREATE OR REPLACE FUNCTION identity.reject_gr7_operational_evidence_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'GR-07 operational evidence is append-only';
END;
$$;

DROP TRIGGER IF EXISTS evidence_audit_integrity_runs_immutable ON identity.evidence_audit_integrity_runs;
CREATE TRIGGER evidence_audit_integrity_runs_immutable
BEFORE UPDATE OR DELETE ON identity.evidence_audit_integrity_runs
FOR EACH ROW EXECUTE FUNCTION identity.reject_gr7_operational_evidence_mutation();

DROP TRIGGER IF EXISTS evidence_audit_integrity_discrepancies_immutable ON identity.evidence_audit_integrity_discrepancies;
CREATE TRIGGER evidence_audit_integrity_discrepancies_immutable
BEFORE UPDATE OR DELETE ON identity.evidence_audit_integrity_discrepancies
FOR EACH ROW EXECUTE FUNCTION identity.reject_gr7_operational_evidence_mutation();

DROP TRIGGER IF EXISTS evidence_audit_cleanup_approval_events_immutable ON identity.evidence_audit_cleanup_approval_events;
CREATE TRIGGER evidence_audit_cleanup_approval_events_immutable
BEFORE UPDATE OR DELETE ON identity.evidence_audit_cleanup_approval_events
FOR EACH ROW EXECUTE FUNCTION identity.reject_gr7_operational_evidence_mutation();

ALTER TABLE identity.evidence_audit_integrity_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_integrity_schedules FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_integrity_schedules_tenant_policy ON identity.evidence_audit_integrity_schedules;
CREATE POLICY evidence_audit_integrity_schedules_tenant_policy ON identity.evidence_audit_integrity_schedules
  USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE identity.evidence_audit_integrity_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_integrity_runs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_integrity_runs_tenant_policy ON identity.evidence_audit_integrity_runs;
CREATE POLICY evidence_audit_integrity_runs_tenant_policy ON identity.evidence_audit_integrity_runs
  USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE identity.evidence_audit_integrity_discrepancies ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_integrity_discrepancies FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_integrity_discrepancies_tenant_policy ON identity.evidence_audit_integrity_discrepancies;
CREATE POLICY evidence_audit_integrity_discrepancies_tenant_policy ON identity.evidence_audit_integrity_discrepancies
  USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE identity.evidence_audit_cleanup_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_cleanup_approvals FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_cleanup_approvals_tenant_policy ON identity.evidence_audit_cleanup_approvals;
CREATE POLICY evidence_audit_cleanup_approvals_tenant_policy ON identity.evidence_audit_cleanup_approvals
  USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE identity.evidence_audit_cleanup_approval_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_cleanup_approval_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_cleanup_approval_events_tenant_policy ON identity.evidence_audit_cleanup_approval_events;
CREATE POLICY evidence_audit_cleanup_approval_events_tenant_policy ON identity.evidence_audit_cleanup_approval_events
  USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

COMMENT ON TABLE identity.evidence_audit_integrity_schedules IS
  'Tenant-scoped due schedule and lease state. Scheduler must claim bounded work with database-time lease and an advisory lock before reading chain pages.';
COMMENT ON TABLE identity.evidence_audit_integrity_runs IS
  'Append-only full-chain verification run evidence. A run is HEALTHY only when all events and the persisted head verify.';
COMMENT ON TABLE identity.evidence_audit_integrity_discrepancies IS
  'Append-only discrepancy evidence linked to immutable integrity run history.';
COMMENT ON TABLE identity.evidence_audit_cleanup_approvals IS
  'Dual-control cleanup authorization. Approval does not delete objects; execution must recheck evidence commit, object version, legal hold and retention.';
COMMENT ON TABLE identity.evidence_audit_cleanup_approval_events IS
  'Append-only request, approval, rejection, revocation and execution authorization history.';

COMMIT;

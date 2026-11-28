BEGIN;

-- Keep P207 bootstrappable from the P205 baseline: create its schedule table
-- before applying additive upgrades for installations that already ran P206.
CREATE TABLE IF NOT EXISTS identity.evidence_audit_integrity_schedules (
  tenant_id UUID PRIMARY KEY REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  interval_seconds INTEGER NOT NULL DEFAULT 900 CHECK(interval_seconds BETWEEN 60 AND 604800),
  next_check_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_started_at TIMESTAMPTZ,
  last_completed_at TIMESTAMPTZ,
  lease_owner TEXT,
  lease_expires_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK((lease_owner IS NULL AND lease_expires_at IS NULL) OR (lease_owner IS NOT NULL AND lease_expires_at IS NOT NULL))
);

ALTER TABLE identity.evidence_audit_integrity_schedules
  ADD COLUMN IF NOT EXISTS consecutive_failures INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_error_code VARCHAR(80);

ALTER TABLE identity.evidence_audit_delivery_outbox
  ADD COLUMN IF NOT EXISTS dead_lettered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS operator_requeue_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_operator_actor_id TEXT,
  ADD COLUMN IF NOT EXISTS last_operator_reason TEXT,
  ADD COLUMN IF NOT EXISTS last_operator_command_id TEXT,
  ADD COLUMN IF NOT EXISTS last_operator_action_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS evidence_audit_outbox_tenant_id_uq
  ON identity.evidence_audit_delivery_outbox(tenant_id,id);
CREATE INDEX IF NOT EXISTS evidence_audit_outbox_dead_letter_idx
  ON identity.evidence_audit_delivery_outbox(tenant_id,dead_lettered_at DESC NULLS LAST)
  WHERE status='dead_letter';

CREATE OR REPLACE FUNCTION identity.stamp_evidence_audit_outbox_dead_letter()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status='dead_letter' AND OLD.status IS DISTINCT FROM 'dead_letter' THEN
    NEW.dead_lettered_at:=COALESCE(NEW.dead_lettered_at,now());
  ELSIF OLD.status='dead_letter' AND NEW.status<>'dead_letter' THEN
    NEW.dead_lettered_at:=NULL;
  END IF;
  NEW.updated_at:=now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS evidence_audit_outbox_dead_letter_stamp ON identity.evidence_audit_delivery_outbox;
CREATE TRIGGER evidence_audit_outbox_dead_letter_stamp
BEFORE UPDATE OF status ON identity.evidence_audit_delivery_outbox
FOR EACH ROW EXECUTE FUNCTION identity.stamp_evidence_audit_outbox_dead_letter();

CREATE INDEX IF NOT EXISTS evidence_audit_integrity_schedule_due_idx
  ON identity.evidence_audit_integrity_schedules(next_check_at,tenant_id)
  WHERE enabled=TRUE;

CREATE TABLE IF NOT EXISTS identity.evidence_audit_integrity_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  status VARCHAR(16) NOT NULL CHECK(status IN ('HEALTHY','DEGRADED','FAILED','NOT_OBSERVED')),
  started_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL,
  checked_sequence BIGINT NOT NULL DEFAULT 0 CHECK(checked_sequence>=0),
  observed_event_count BIGINT NOT NULL DEFAULT 0 CHECK(observed_event_count>=0),
  expected_next_sequence BIGINT,
  observed_head_hash CHAR(64),
  discrepancy_count INTEGER NOT NULL DEFAULT 0 CHECK(discrepancy_count>=0),
  verifier_version VARCHAR(32) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,id),
  CHECK(completed_at>=started_at),
  CHECK(observed_head_hash IS NULL OR observed_head_hash ~ '^[0-9a-f]{64}$')
);
CREATE INDEX IF NOT EXISTS evidence_audit_integrity_runs_recent_idx
  ON identity.evidence_audit_integrity_runs(tenant_id,started_at DESC);

CREATE TABLE IF NOT EXISTS identity.evidence_audit_integrity_discrepancies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  run_id UUID NOT NULL,
  sequence BIGINT,
  reason_code VARCHAR(80) NOT NULL,
  expected_value JSONB,
  observed_value JSONB,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY(tenant_id,run_id)
    REFERENCES identity.evidence_audit_integrity_runs(tenant_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS evidence_audit_integrity_discrepancies_run_idx
  ON identity.evidence_audit_integrity_discrepancies(tenant_id,run_id,detected_at);

CREATE TABLE IF NOT EXISTS identity.evidence_audit_outbox_operations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  outbox_id UUID NOT NULL,
  command_id UUID NOT NULL,
  actor_id UUID NOT NULL,
  action VARCHAR(20) NOT NULL CHECK(action IN ('REQUEUED')),
  reason TEXT NOT NULL CHECK(length(btrim(reason))>=8),
  previous_attempts INTEGER NOT NULL CHECK(previous_attempts>=0),
  result JSONB NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,command_id),
  FOREIGN KEY(tenant_id,outbox_id)
    REFERENCES identity.evidence_audit_delivery_outbox(tenant_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS evidence_audit_outbox_operations_history_idx
  ON identity.evidence_audit_outbox_operations(tenant_id,outbox_id,occurred_at DESC);

CREATE OR REPLACE FUNCTION identity.reject_p207_audit_operational_evidence_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'P207 audit operational evidence is append-only';
END;
$$;
DROP TRIGGER IF EXISTS evidence_audit_integrity_runs_immutable ON identity.evidence_audit_integrity_runs;
CREATE TRIGGER evidence_audit_integrity_runs_immutable
BEFORE UPDATE OR DELETE ON identity.evidence_audit_integrity_runs
FOR EACH ROW EXECUTE FUNCTION identity.reject_p207_audit_operational_evidence_mutation();
DROP TRIGGER IF EXISTS evidence_audit_integrity_discrepancies_immutable ON identity.evidence_audit_integrity_discrepancies;
CREATE TRIGGER evidence_audit_integrity_discrepancies_immutable
BEFORE UPDATE OR DELETE ON identity.evidence_audit_integrity_discrepancies
FOR EACH ROW EXECUTE FUNCTION identity.reject_p207_audit_operational_evidence_mutation();
DROP TRIGGER IF EXISTS evidence_audit_outbox_operations_immutable ON identity.evidence_audit_outbox_operations;
CREATE TRIGGER evidence_audit_outbox_operations_immutable
BEFORE UPDATE OR DELETE ON identity.evidence_audit_outbox_operations
FOR EACH ROW EXECUTE FUNCTION identity.reject_p207_audit_operational_evidence_mutation();

ALTER TABLE identity.evidence_audit_integrity_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_integrity_schedules FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_integrity_schedules_tenant_policy ON identity.evidence_audit_integrity_schedules;
CREATE POLICY evidence_audit_integrity_schedules_tenant_policy ON identity.evidence_audit_integrity_schedules
  USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE identity.evidence_audit_integrity_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_integrity_runs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_integrity_runs_tenant_policy ON identity.evidence_audit_integrity_runs;
CREATE POLICY evidence_audit_integrity_runs_tenant_policy ON identity.evidence_audit_integrity_runs
  USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE identity.evidence_audit_integrity_discrepancies ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_integrity_discrepancies FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_integrity_discrepancies_tenant_policy ON identity.evidence_audit_integrity_discrepancies;
CREATE POLICY evidence_audit_integrity_discrepancies_tenant_policy ON identity.evidence_audit_integrity_discrepancies
  USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE identity.evidence_audit_outbox_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_outbox_operations FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_outbox_operations_tenant_policy ON identity.evidence_audit_outbox_operations;
CREATE POLICY evidence_audit_outbox_operations_tenant_policy ON identity.evidence_audit_outbox_operations
  USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

INSERT INTO identity.permissions(code,description)
VALUES
 ('platform.evidence_audit.integrity.read','Read tenant-scoped evidence audit integrity runs.'),
 ('platform.evidence_audit.outbox.read','Read tenant-scoped evidence audit outbox operations.'),
 ('platform.evidence_audit.outbox.requeue','Requeue a dead-letter evidence audit delivery after MFA step-up.')
ON CONFLICT(code) DO NOTHING;

INSERT INTO identity.evidence_audit_integrity_schedules(tenant_id)
SELECT id FROM tenant.tenants WHERE status='active'
ON CONFLICT(tenant_id) DO NOTHING;

CREATE OR REPLACE FUNCTION identity.ensure_evidence_audit_integrity_schedule()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status='active' THEN
    INSERT INTO identity.evidence_audit_integrity_schedules(tenant_id)
    VALUES(NEW.id) ON CONFLICT(tenant_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS tenant_audit_integrity_schedule_create ON tenant.tenants;
CREATE TRIGGER tenant_audit_integrity_schedule_create
AFTER INSERT OR UPDATE OF status ON tenant.tenants
FOR EACH ROW EXECUTE FUNCTION identity.ensure_evidence_audit_integrity_schedule();

COMMENT ON TABLE identity.evidence_audit_integrity_schedules IS
  'Per-tenant database-backed audit verification cadence and worker lease. Worker scans tenant.tenants then claims each schedule under app.tenant_id.';
COMMENT ON TABLE identity.evidence_audit_integrity_runs IS
  'Append-only full audit-chain verification observations. HEALTHY requires a complete hash chain and matching persisted head.';
COMMENT ON TABLE identity.evidence_audit_integrity_discrepancies IS
  'Append-only hash-chain discrepancy detail linked to immutable integrity run history.';
COMMENT ON TABLE identity.evidence_audit_outbox_operations IS
  'Append-only idempotent operator actions for evidence audit delivery outbox rows; contains no event payload.';

COMMIT;

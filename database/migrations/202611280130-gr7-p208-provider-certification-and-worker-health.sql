BEGIN;

CREATE TABLE IF NOT EXISTS identity.evidence_audit_provider_certifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  provider_code VARCHAR(64) NOT NULL,
  status VARCHAR(16) NOT NULL CHECK(status IN ('CERTIFIED','FAILED','INCOMPLETE')),
  endpoint_origin TEXT NOT NULL,
  certificate_sha256 CHAR(64) NOT NULL CHECK(certificate_sha256 ~ '^[0-9a-f]{64}$'),
  result_summary JSONB NOT NULL,
  production_enabled BOOLEAN NOT NULL DEFAULT FALSE CHECK(production_enabled=FALSE),
  started_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,id),
  CHECK(completed_at>=started_at)
);
CREATE INDEX IF NOT EXISTS evidence_audit_provider_certifications_recent_idx
  ON identity.evidence_audit_provider_certifications(tenant_id,provider_code,completed_at DESC);

CREATE TABLE IF NOT EXISTS identity.evidence_audit_provider_certification_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  certification_id UUID NOT NULL,
  check_name VARCHAR(80) NOT NULL,
  status VARCHAR(8) NOT NULL CHECK(status IN ('PASS','FAIL')),
  error_code VARCHAR(100),
  evidence JSONB NOT NULL DEFAULT '{}'::jsonb,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY(tenant_id,certification_id)
    REFERENCES identity.evidence_audit_provider_certifications(tenant_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS evidence_audit_provider_certification_checks_idx
  ON identity.evidence_audit_provider_certification_checks(tenant_id,certification_id,checked_at);

CREATE TABLE IF NOT EXISTS identity.evidence_audit_worker_heartbeats (
  tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
  worker_id VARCHAR(120) NOT NULL,
  heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  state VARCHAR(16) NOT NULL CHECK(state IN ('RUNNING','IDLE','DEGRADED','STOPPING')),
  last_run_id UUID,
  last_error_code VARCHAR(100),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(tenant_id,worker_id)
);
CREATE INDEX IF NOT EXISTS evidence_audit_worker_heartbeats_recent_idx
  ON identity.evidence_audit_worker_heartbeats(tenant_id,heartbeat_at DESC);

CREATE OR REPLACE FUNCTION identity.reject_p208_provider_certification_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'P208 provider certification evidence is append-only';
END;
$$;
DROP TRIGGER IF EXISTS provider_certification_immutable ON identity.evidence_audit_provider_certifications;
CREATE TRIGGER provider_certification_immutable
BEFORE UPDATE OR DELETE ON identity.evidence_audit_provider_certifications
FOR EACH ROW EXECUTE FUNCTION identity.reject_p208_provider_certification_mutation();
DROP TRIGGER IF EXISTS provider_certification_checks_immutable ON identity.evidence_audit_provider_certification_checks;
CREATE TRIGGER provider_certification_checks_immutable
BEFORE UPDATE OR DELETE ON identity.evidence_audit_provider_certification_checks
FOR EACH ROW EXECUTE FUNCTION identity.reject_p208_provider_certification_mutation();

ALTER TABLE identity.evidence_audit_provider_certifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_provider_certifications FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_provider_certifications_tenant_policy ON identity.evidence_audit_provider_certifications;
CREATE POLICY evidence_audit_provider_certifications_tenant_policy ON identity.evidence_audit_provider_certifications
  USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE identity.evidence_audit_provider_certification_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_provider_certification_checks FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_provider_certification_checks_tenant_policy ON identity.evidence_audit_provider_certification_checks;
CREATE POLICY evidence_audit_provider_certification_checks_tenant_policy ON identity.evidence_audit_provider_certification_checks
  USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE identity.evidence_audit_worker_heartbeats ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_worker_heartbeats FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_worker_heartbeats_tenant_policy ON identity.evidence_audit_worker_heartbeats;
CREATE POLICY evidence_audit_worker_heartbeats_tenant_policy ON identity.evidence_audit_worker_heartbeats
  USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

INSERT INTO identity.permissions(code,description)
VALUES
 ('platform.evidence_audit.provider.read','Read tenant-scoped evidence provider sandbox certification history.'),
 ('platform.evidence_audit.worker.read','Read tenant-scoped evidence audit worker heartbeats.')
ON CONFLICT(code) DO NOTHING;

COMMENT ON TABLE identity.evidence_audit_provider_certifications IS
  'Append-only sandbox conformance result. production_enabled is constrained false; independent security approval is separate.';
COMMENT ON TABLE identity.evidence_audit_provider_certification_checks IS
  'Append-only individual sandbox provider conformance checks.';
COMMENT ON TABLE identity.evidence_audit_worker_heartbeats IS
  'Mutable tenant-scoped liveness observations for the database-backed audit integrity worker.';

COMMIT;

BEGIN;
CREATE TABLE IF NOT EXISTS identity.evidence_audit_p212_provider_operation_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 operation_id UUID NOT NULL,
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
 provider_id UUID NOT NULL,
 provider_code VARCHAR(64) NOT NULL,
 actor_id TEXT NOT NULL,
 action VARCHAR(24) NOT NULL CHECK(action IN ('provider.read','provider.write','provider.delete')),
 endpoint_origin TEXT NOT NULL CHECK(endpoint_origin ~ '^https://[^/?#]+$'),
 outcome VARCHAR(12) NOT NULL CHECK(outcome IN ('SUCCEEDED','FAILED')),
 started_at TIMESTAMPTZ NOT NULL,
 completed_at TIMESTAMPTZ NOT NULL,
 duration_ms INTEGER NOT NULL CHECK(duration_ms>=0),
 error_code VARCHAR(100),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,provider_id) REFERENCES identity.evidence_audit_provider_registry(tenant_id,id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,operation_id)
);
CREATE INDEX IF NOT EXISTS evidence_audit_p212_provider_operations_recent_idx
 ON identity.evidence_audit_p212_provider_operation_events(tenant_id,provider_code,started_at DESC);
CREATE OR REPLACE FUNCTION identity.reject_p212_provider_operation_event_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'P212 provider operation evidence is append-only'; END;
$$;
DROP TRIGGER IF EXISTS evidence_audit_p212_provider_operation_events_immutable ON identity.evidence_audit_p212_provider_operation_events;
CREATE TRIGGER evidence_audit_p212_provider_operation_events_immutable
 BEFORE UPDATE OR DELETE ON identity.evidence_audit_p212_provider_operation_events
 FOR EACH ROW EXECUTE FUNCTION identity.reject_p212_provider_operation_event_mutation();
ALTER TABLE identity.evidence_audit_p212_provider_operation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_p212_provider_operation_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_p212_provider_operation_events_tenant_policy ON identity.evidence_audit_p212_provider_operation_events;
CREATE POLICY evidence_audit_p212_provider_operation_events_tenant_policy
 ON identity.evidence_audit_p212_provider_operation_events
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('platform.evidence_audit.provider.operation_history.read','Read tenant-scoped provider operation governance history.')
ON CONFLICT(code) DO NOTHING;
COMMIT;

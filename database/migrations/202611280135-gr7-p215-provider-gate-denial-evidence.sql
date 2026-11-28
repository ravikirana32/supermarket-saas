BEGIN;
CREATE TABLE IF NOT EXISTS identity.evidence_audit_p215_provider_gate_denials (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 operation_id UUID NOT NULL,
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
 provider_code VARCHAR(64) NOT NULL,
 actor_id TEXT NOT NULL,
 action VARCHAR(24) NOT NULL CHECK(action IN ('provider.read','provider.write','provider.delete')),
 endpoint_origin TEXT,
 denial_code VARCHAR(100) NOT NULL,
 details JSONB NOT NULL DEFAULT '{}'::jsonb,
 attempted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,operation_id)
);
CREATE INDEX IF NOT EXISTS evidence_audit_p215_gate_denials_recent_idx
 ON identity.evidence_audit_p215_provider_gate_denials(tenant_id,provider_code,attempted_at DESC);
CREATE OR REPLACE FUNCTION identity.reject_p215_provider_gate_denial_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'P215 provider gate denial evidence is append-only'; END; $$;
DROP TRIGGER IF EXISTS evidence_audit_p215_provider_gate_denials_immutable ON identity.evidence_audit_p215_provider_gate_denials;
CREATE TRIGGER evidence_audit_p215_provider_gate_denials_immutable
 BEFORE UPDATE OR DELETE ON identity.evidence_audit_p215_provider_gate_denials
 FOR EACH ROW EXECUTE FUNCTION identity.reject_p215_provider_gate_denial_mutation();
ALTER TABLE identity.evidence_audit_p215_provider_gate_denials ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_p215_provider_gate_denials FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS evidence_audit_p215_provider_gate_denials_tenant_policy ON identity.evidence_audit_p215_provider_gate_denials;
CREATE POLICY evidence_audit_p215_provider_gate_denials_tenant_policy
 ON identity.evidence_audit_p215_provider_gate_denials
 USING (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK (tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

BEGIN;
CREATE TABLE IF NOT EXISTS identity.evidence_audit_p217_provider_circuit_state(
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
 provider_id UUID NOT NULL,
 provider_code VARCHAR(64) NOT NULL,
 state VARCHAR(12) NOT NULL DEFAULT 'CLOSED' CHECK(state IN ('CLOSED','OPEN','HALF_OPEN')),
 failure_count INTEGER NOT NULL DEFAULT 0 CHECK(failure_count>=0),
 window_started_at TIMESTAMPTZ,
 open_until TIMESTAMPTZ,
 probe_operation_id UUID,
 last_success_at TIMESTAMPTZ,
 last_error_code VARCHAR(100),
 revision INTEGER NOT NULL DEFAULT 1,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,provider_id),
 FOREIGN KEY(tenant_id,provider_id) REFERENCES identity.evidence_audit_provider_registry(tenant_id,id) ON DELETE RESTRICT
);
CREATE TABLE IF NOT EXISTS identity.evidence_audit_p217_provider_circuit_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
 provider_id UUID NOT NULL,
 provider_code VARCHAR(64) NOT NULL,
 operation_id UUID NOT NULL,
 event_type VARCHAR(32) NOT NULL,
 previous_state VARCHAR(12) NOT NULL,
 next_state VARCHAR(12) NOT NULL,
 failure_count INTEGER NOT NULL,
 error_code VARCHAR(100),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,provider_id) REFERENCES identity.evidence_audit_provider_registry(tenant_id,id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,operation_id,event_type)
);
CREATE INDEX IF NOT EXISTS evidence_audit_p217_circuit_events_recent_idx ON identity.evidence_audit_p217_provider_circuit_events(tenant_id,provider_code,created_at DESC);
CREATE OR REPLACE FUNCTION identity.reject_p217_provider_circuit_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'P217 circuit events are append-only'; END; $$;
DROP TRIGGER IF EXISTS evidence_audit_p217_provider_circuit_events_immutable ON identity.evidence_audit_p217_provider_circuit_events;
CREATE TRIGGER evidence_audit_p217_provider_circuit_events_immutable BEFORE UPDATE OR DELETE ON identity.evidence_audit_p217_provider_circuit_events FOR EACH ROW EXECUTE FUNCTION identity.reject_p217_provider_circuit_event_mutation();
ALTER TABLE identity.evidence_audit_p217_provider_circuit_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_p217_provider_circuit_state FORCE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_p217_provider_circuit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.evidence_audit_p217_provider_circuit_events FORCE ROW LEVEL SECURITY;
CREATE POLICY evidence_audit_p217_circuit_state_tenant_policy ON identity.evidence_audit_p217_provider_circuit_state USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE POLICY evidence_audit_p217_circuit_events_tenant_policy ON identity.evidence_audit_p217_provider_circuit_events USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

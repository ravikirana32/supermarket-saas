BEGIN;
CREATE TABLE IF NOT EXISTS identity.evidence_audit_p210_emergency_controls (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
 provider_id UUID NOT NULL, provider_code VARCHAR(64) NOT NULL,
 operation VARCHAR(12) NOT NULL CHECK(operation IN ('DISABLE','REENABLE')), target_control_id UUID,
 scope JSONB NOT NULL CHECK(jsonb_typeof(scope)='object'), reason TEXT NOT NULL CHECK(length(btrim(reason))>=12),
 expires_at TIMESTAMPTZ, status VARCHAR(20) NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK(status IN ('PENDING_APPROVAL','ACTIVE','RELEASED','EXPIRED')),
 requested_by TEXT NOT NULL, approved_by TEXT, approved_at TIMESTAMPTZ, command_id UUID NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,provider_id) REFERENCES identity.evidence_audit_provider_registry(tenant_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(tenant_id,target_control_id) REFERENCES identity.evidence_audit_p210_emergency_controls(tenant_id,id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,id), UNIQUE(tenant_id,command_id), CHECK(approved_by IS NULL OR approved_by<>requested_by),
 CHECK((operation='DISABLE' AND expires_at IS NOT NULL) OR (operation='REENABLE' AND target_control_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS evidence_audit_p210_emergency_active_idx ON identity.evidence_audit_p210_emergency_controls(tenant_id,provider_id,expires_at) WHERE operation='DISABLE' AND status='ACTIVE';
CREATE TABLE IF NOT EXISTS identity.evidence_audit_p210_emergency_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
 control_id UUID NOT NULL, event_type VARCHAR(32) NOT NULL, actor_id TEXT NOT NULL,
 reason TEXT NOT NULL CHECK(length(btrim(reason))>=8), details JSONB NOT NULL DEFAULT '{}'::jsonb, occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,control_id) REFERENCES identity.evidence_audit_p210_emergency_controls(tenant_id,id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS evidence_audit_p210_emergency_events_idx ON identity.evidence_audit_p210_emergency_events(tenant_id,control_id,occurred_at DESC);
CREATE TABLE IF NOT EXISTS identity.evidence_audit_p210_incident_sla_policies (
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT, severity VARCHAR(12) NOT NULL CHECK(severity IN ('LOW','MEDIUM','HIGH','CRITICAL')),
 acknowledge_seconds INTEGER NOT NULL CHECK(acknowledge_seconds BETWEEN 60 AND 2592000),
 mitigate_seconds INTEGER NOT NULL CHECK(mitigate_seconds BETWEEN acknowledge_seconds AND 2592000),
 resolve_seconds INTEGER NOT NULL CHECK(resolve_seconds BETWEEN mitigate_seconds AND 2592000),
 enabled BOOLEAN NOT NULL DEFAULT TRUE, updated_by TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(tenant_id,severity)
);
CREATE TABLE IF NOT EXISTS identity.evidence_audit_p210_escalation_outbox (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
 incident_id UUID NOT NULL, stage VARCHAR(32) NOT NULL CHECK(stage IN ('ACKNOWLEDGEMENT_OVERDUE','MITIGATION_OVERDUE','RESOLUTION_OVERDUE')),
 idempotency_key VARCHAR(240) NOT NULL, payload JSONB NOT NULL,
 status VARCHAR(12) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','DELIVERED','FAILED')), attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),
 delivery_receipt VARCHAR(240), last_error_code VARCHAR(100), created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), delivered_at TIMESTAMPTZ,
 FOREIGN KEY(tenant_id,incident_id) REFERENCES identity.evidence_audit_provider_incidents(tenant_id,id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key), UNIQUE(tenant_id,id)
);
CREATE INDEX IF NOT EXISTS evidence_audit_p210_escalation_delivery_idx ON identity.evidence_audit_p210_escalation_outbox(tenant_id,status,created_at);
CREATE TABLE IF NOT EXISTS identity.evidence_audit_p210_breakglass_grants (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
 requested_by TEXT NOT NULL, scope JSONB NOT NULL CHECK(jsonb_typeof(scope)='object'),
 actions TEXT[] NOT NULL CHECK(cardinality(actions) BETWEEN 1 AND 10), reason TEXT NOT NULL CHECK(length(btrim(reason))>=20),
 expires_at TIMESTAMPTZ NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK(status IN ('PENDING_APPROVAL','ACTIVE','EXPIRED','REVOKED')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,id)
);
CREATE INDEX IF NOT EXISTS evidence_audit_p210_breakglass_expiry_idx ON identity.evidence_audit_p210_breakglass_grants(tenant_id,expires_at) WHERE status='ACTIVE';
CREATE TABLE IF NOT EXISTS identity.evidence_audit_p210_breakglass_approvals (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, grant_id UUID NOT NULL,
 approver_id TEXT NOT NULL, reason TEXT NOT NULL CHECK(length(btrim(reason))>=12), approved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,grant_id) REFERENCES identity.evidence_audit_p210_breakglass_grants(tenant_id,id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,grant_id,approver_id)
);
CREATE TABLE IF NOT EXISTS identity.evidence_audit_p210_breakglass_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, grant_id UUID NOT NULL,
 event_type VARCHAR(32) NOT NULL CHECK(event_type IN ('REQUESTED','APPROVED','ACCESS_ASSERTED','REVOKED','EXPIRED')),
 actor_id TEXT NOT NULL, reason TEXT NOT NULL CHECK(length(btrim(reason))>=8), details JSONB NOT NULL DEFAULT '{}'::jsonb,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,grant_id) REFERENCES identity.evidence_audit_p210_breakglass_grants(tenant_id,id) ON DELETE RESTRICT
);
CREATE OR REPLACE VIEW identity.evidence_audit_provider_effective_state AS
 SELECT p.tenant_id,p.id AS provider_id,p.provider_code,p.status AS registry_status,
 CASE WHEN p.status<>'ACTIVE' THEN 'BLOCKED'
 WHEN EXISTS(SELECT 1 FROM identity.evidence_audit_p210_emergency_controls c WHERE c.tenant_id=p.tenant_id AND c.provider_id=p.id AND c.operation='DISABLE' AND c.status='ACTIVE' AND c.expires_at>now()) THEN 'EMERGENCY_DISABLED'
 ELSE 'ENABLED' END AS effective_state
 FROM identity.evidence_audit_provider_registry p
 WHERE p.tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid;
CREATE OR REPLACE FUNCTION identity.reject_p210_history_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'P210 emergency and break-glass history is append-only'; END;
$$;
DROP TRIGGER IF EXISTS evidence_audit_p210_emergency_events_immutable ON identity.evidence_audit_p210_emergency_events;
CREATE TRIGGER evidence_audit_p210_emergency_events_immutable BEFORE UPDATE OR DELETE ON identity.evidence_audit_p210_emergency_events FOR EACH ROW EXECUTE FUNCTION identity.reject_p210_history_mutation();
DROP TRIGGER IF EXISTS evidence_audit_p210_breakglass_events_immutable ON identity.evidence_audit_p210_breakglass_events;
CREATE TRIGGER evidence_audit_p210_breakglass_events_immutable BEFORE UPDATE OR DELETE ON identity.evidence_audit_p210_breakglass_events FOR EACH ROW EXECUTE FUNCTION identity.reject_p210_history_mutation();
DROP TRIGGER IF EXISTS evidence_audit_p210_breakglass_approvals_immutable ON identity.evidence_audit_p210_breakglass_approvals;
CREATE TRIGGER evidence_audit_p210_breakglass_approvals_immutable BEFORE UPDATE OR DELETE ON identity.evidence_audit_p210_breakglass_approvals FOR EACH ROW EXECUTE FUNCTION identity.reject_p210_history_mutation();
DO $$
DECLARE t TEXT;
BEGIN
 FOREACH t IN ARRAY ARRAY['evidence_audit_p210_emergency_controls','evidence_audit_p210_emergency_events','evidence_audit_p210_incident_sla_policies','evidence_audit_p210_escalation_outbox','evidence_audit_p210_breakglass_grants','evidence_audit_p210_breakglass_approvals','evidence_audit_p210_breakglass_events']
 LOOP
  EXECUTE format('ALTER TABLE identity.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE identity.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('DROP POLICY IF EXISTS %I ON identity.%I',t||'_tenant_policy',t);
  EXECUTE format('CREATE POLICY %I ON identity.%I USING (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_policy',t);
 END LOOP;
END;
$$;
INSERT INTO identity.permissions(code,description) VALUES
 ('platform.evidence_audit.emergency.read','Read effective provider emergency control state.'),
 ('platform.evidence_audit.emergency.manage','Request emergency provider disable or re-enable controls.'),
 ('platform.evidence_audit.emergency.approve','Independently approve emergency provider disable or re-enable controls.'),
 ('platform.evidence_audit.sla.read','Read incident SLA policy and escalation delivery records.'),
 ('platform.evidence_audit.sla.manage','Manage incident SLA policies, evaluate escalation deadlines and record delivery receipts.'),
 ('platform.evidence_audit.breakglass.request','Request a short-lived scoped break-glass grant.'),
 ('platform.evidence_audit.breakglass.approve','Approve a break-glass grant as an independent approver.'),
 ('platform.evidence_audit.breakglass.assert','Assert scope of an active break-glass grant and append access evidence.')
ON CONFLICT(code) DO NOTHING;
COMMENT ON VIEW identity.evidence_audit_provider_effective_state IS 'Effective provider gate. Consumers must check effective_state before each provider operation; P210 does not revoke external credentials or retrofit unknown integrations.';
COMMENT ON TABLE identity.evidence_audit_p210_escalation_outbox IS 'Idempotent incident SLA escalation outbox. Delivery is external; record provider receipt only after delivery.';
COMMENT ON TABLE identity.evidence_audit_p210_breakglass_grants IS 'Short-lived, two-approver, tenant-scoped emergency elevation. Does not bypass route authentication or permissions unless an explicit consumer checks the grant.';
COMMIT;
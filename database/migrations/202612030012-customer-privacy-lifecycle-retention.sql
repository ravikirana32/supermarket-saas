BEGIN;
ALTER TABLE commerce.customer_privacy_requests
 ADD CONSTRAINT customer_privacy_requests_id_tenant_uq UNIQUE(id,tenant_id),
 ADD COLUMN result_fingerprint CHAR(64),
 ADD COLUMN result_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
 ADD COLUMN decision_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 ADD COLUMN decision_at TIMESTAMPTZ,
 ADD COLUMN outcome_note VARCHAR(1000);
CREATE INDEX customer_privacy_requests_status_idx ON commerce.customer_privacy_requests(tenant_id,status,requested_at);

CREATE TABLE commerce.customer_privacy_request_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,request_id UUID NOT NULL,
 event_type VARCHAR(40) NOT NULL CHECK(event_type IN ('requested','exported','processing','approved','rejected','completed','blocked_by_hold','retention_redacted')),
 actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 detail JSONB NOT NULL DEFAULT '{}'::jsonb,occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(request_id,tenant_id) REFERENCES commerce.customer_privacy_requests(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(id,tenant_id)
);
CREATE INDEX customer_privacy_request_events_idx ON commerce.customer_privacy_request_events(tenant_id,request_id,occurred_at DESC);
CREATE FUNCTION commerce.reject_customer_privacy_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'CUSTOMER_PRIVACY_EVENTS_ARE_APPEND_ONLY'; END $$;
CREATE TRIGGER customer_privacy_request_events_append_only
 BEFORE UPDATE OR DELETE ON commerce.customer_privacy_request_events
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_customer_privacy_event_mutation();

CREATE TABLE commerce.customer_privacy_holds(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,customer_id UUID NOT NULL,
 hold_type VARCHAR(32) NOT NULL CHECK(hold_type IN ('legal','financial','dispute','operational')),
 reason VARCHAR(1000) NOT NULL,source_reference VARCHAR(160),
 active BOOLEAN NOT NULL DEFAULT true,created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 released_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 released_at TIMESTAMPTZ,
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(id,tenant_id),
 CHECK((active AND released_at IS NULL) OR (NOT active AND released_at IS NOT NULL))
);
CREATE INDEX customer_privacy_holds_active_idx ON commerce.customer_privacy_holds(tenant_id,customer_id) WHERE active;

CREATE TABLE commerce.customer_retention_policies(
 tenant_id UUID PRIMARY KEY REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 notification_payload_retention_days INTEGER NOT NULL DEFAULT 90 CHECK(notification_payload_retention_days BETWEEN 30 AND 3650),
 notification_destination_retention_days INTEGER NOT NULL DEFAULT 365 CHECK(notification_destination_retention_days BETWEEN 90 AND 3650),
 privacy_audit_retention_years INTEGER NOT NULL DEFAULT 7 CHECK(privacy_audit_retention_years BETWEEN 7 AND 20),
 updated_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO commerce.customer_retention_policies(tenant_id) SELECT id FROM tenant.tenants ON CONFLICT(tenant_id) DO NOTHING;
CREATE TABLE commerce.customer_retention_runs(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 run_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),run_completed_at TIMESTAMPTZ,
 payloads_redacted INTEGER NOT NULL DEFAULT 0,destinations_redacted INTEGER NOT NULL DEFAULT 0,
 status VARCHAR(16) NOT NULL DEFAULT 'running' CHECK(status IN ('running','completed','failed')),
 failure_code VARCHAR(80)
);
CREATE INDEX customer_retention_runs_tenant_idx ON commerce.customer_retention_runs(tenant_id,run_started_at DESC);

ALTER TABLE commerce.customer_privacy_request_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.customer_privacy_request_events FORCE ROW LEVEL SECURITY;
CREATE POLICY customer_privacy_request_events_tenant_policy ON commerce.customer_privacy_request_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.customer_privacy_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.customer_privacy_holds FORCE ROW LEVEL SECURITY;
CREATE POLICY customer_privacy_holds_tenant_policy ON commerce.customer_privacy_holds
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.customer_retention_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.customer_retention_policies FORCE ROW LEVEL SECURITY;
CREATE POLICY customer_retention_policies_tenant_policy ON commerce.customer_retention_policies
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.customer_retention_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.customer_retention_runs FORCE ROW LEVEL SECURITY;
CREATE POLICY customer_retention_runs_tenant_policy ON commerce.customer_retention_runs
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

INSERT INTO identity.permissions(code,description) VALUES
 ('commerce.customer.privacy.manage','Review customer privacy requests, legal holds and retention policies')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
 SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
 WHERE r.code='tenant-owner' AND p.code='commerce.customer.privacy.manage'
ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;
BEGIN;
CREATE TABLE finance.supplier_tds_certificates(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,supplier_id UUID NOT NULL,section_code VARCHAR(20) NOT NULL,certificate_number VARCHAR(100) NOT NULL,
 authorized_rate_basis_points INTEGER NOT NULL CHECK(authorized_rate_basis_points BETWEEN 0 AND 10000),max_base_minor BIGINT CHECK(max_base_minor IS NULL OR max_base_minor>0),
 valid_from DATE NOT NULL,valid_to DATE NOT NULL,evidence_reference VARCHAR(500) NOT NULL,status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','verified','revoked')),
 created_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,verified_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,verified_at TIMESTAMPTZ,verification_note VARCHAR(500),
 revoked_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,revoked_at TIMESTAMPTZ,revocation_note VARCHAR(500),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id),FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE RESTRICT,CHECK(valid_to>=valid_from),CHECK(length(trim(evidence_reference))>=4),
 CHECK((status='pending' AND verified_by IS NULL AND verified_at IS NULL) OR (status='verified' AND verified_by IS NOT NULL AND verified_at IS NOT NULL) OR status='revoked'));
CREATE UNIQUE INDEX supplier_tds_certificate_number_uq ON finance.supplier_tds_certificates(tenant_id,supplier_id,section_code,certificate_number);
CREATE INDEX supplier_tds_certificate_active_idx ON finance.supplier_tds_certificates(tenant_id,supplier_id,section_code,valid_from,valid_to) WHERE status='verified';
CREATE TABLE finance.supplier_tds_certificate_events(id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,certificate_id UUID NOT NULL,actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,event_type VARCHAR(16) NOT NULL CHECK(event_type IN ('created','verified','revoked')),note VARCHAR(500) NOT NULL CHECK(length(trim(note))>=5),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),FOREIGN KEY(certificate_id,tenant_id) REFERENCES finance.supplier_tds_certificates(id,tenant_id) ON DELETE RESTRICT);
CREATE INDEX supplier_tds_certificate_events_idx ON finance.supplier_tds_certificate_events(tenant_id,certificate_id,created_at DESC);
ALTER TABLE finance.supplier_tds_certificates ENABLE ROW LEVEL SECURITY;ALTER TABLE finance.supplier_tds_certificates FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_tds_certificates_tenant_isolation ON finance.supplier_tds_certificates USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.supplier_tds_certificate_events ENABLE ROW LEVEL SECURITY;ALTER TABLE finance.supplier_tds_certificate_events FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_tds_certificate_events_tenant_isolation ON finance.supplier_tds_certificate_events USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION finance.reject_supplier_tds_certificate_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'supplier_tds_certificate_events_are_append_only'; END $$;
CREATE TRIGGER supplier_tds_certificate_events_no_update_delete BEFORE UPDATE OR DELETE ON finance.supplier_tds_certificate_events FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_tds_certificate_event_mutation();
COMMIT;

BEGIN;
CREATE TABLE procurement.supplier_foreign_tax_profiles(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 supplier_id UUID NOT NULL,
 country_code CHAR(2) NOT NULL CHECK(country_code ~ '^[A-Z]{2}$' AND country_code<>'IN'),
 tin_ciphertext BYTEA NOT NULL,
 tin_iv BYTEA NOT NULL CHECK(octet_length(tin_iv)=12),
 tin_auth_tag BYTEA NOT NULL CHECK(octet_length(tin_auth_tag)=16),
 tin_hmac CHAR(64) NOT NULL,
 tin_masked VARCHAR(48) NOT NULL,
 legal_entity_type VARCHAR(40) NOT NULL CHECK(legal_entity_type IN ('individual','company','huf','firm','association_of_persons','trust','body_of_individuals','local_authority','artificial_juridical_person','government')),
 tax_form_type VARCHAR(32) NOT NULL CHECK(tax_form_type IN ('w8_ben','w8_ben_e','residency_certificate','other')),
 treaty_relief_claimed BOOLEAN NOT NULL DEFAULT false,
 treaty_article VARCHAR(120),
 valid_from DATE NOT NULL,
 valid_to DATE NOT NULL,
 evidence_reference VARCHAR(500) NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review','accepted','rejected')),
 submitted_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
 reviewed_at TIMESTAMPTZ,
 review_note VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,supplier_id,country_code),
 UNIQUE(tenant_id,country_code,tin_hmac),
 UNIQUE(id,tenant_id),
 CHECK(valid_to>=valid_from),
 CHECK(NOT treaty_relief_claimed OR (treaty_article IS NOT NULL AND length(trim(treaty_article))>0)),
 CHECK((status='pending_review' AND reviewed_by IS NULL AND reviewed_at IS NULL)
    OR (status IN ('accepted','rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL))
);
CREATE TABLE procurement.supplier_foreign_tax_profile_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 supplier_id UUID NOT NULL,
 profile_id UUID NOT NULL,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(16) NOT NULL CHECK(event_type IN ('submitted','resubmitted','accepted','rejected')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(profile_id,tenant_id) REFERENCES procurement.supplier_foreign_tax_profiles(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX supplier_foreign_tax_profiles_status_idx ON procurement.supplier_foreign_tax_profiles(tenant_id,status,updated_at DESC);
CREATE INDEX supplier_foreign_tax_profile_events_idx ON procurement.supplier_foreign_tax_profile_events(tenant_id,profile_id,occurred_at DESC);
ALTER TABLE procurement.supplier_foreign_tax_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement.supplier_foreign_tax_profiles FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_foreign_tax_profiles_tenant ON procurement.supplier_foreign_tax_profiles
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE procurement.supplier_foreign_tax_profile_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE procurement.supplier_foreign_tax_profile_events FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_foreign_tax_profile_events_tenant ON procurement.supplier_foreign_tax_profile_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION procurement.reject_supplier_foreign_tax_profile_event_mutation_p436() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SUPPLIER_FOREIGN_TAX_PROFILE_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER supplier_foreign_tax_profile_events_append_only BEFORE UPDATE OR DELETE
 ON procurement.supplier_foreign_tax_profile_events FOR EACH ROW EXECUTE FUNCTION procurement.reject_supplier_foreign_tax_profile_event_mutation_p436();
COMMIT;

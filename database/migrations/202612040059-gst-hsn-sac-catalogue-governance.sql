BEGIN;
CREATE TABLE finance.gst_hsn_sac_catalogue(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,
 classification_type VARCHAR(8) NOT NULL CHECK(classification_type IN ('hsn','sac')),
 code VARCHAR(8) NOT NULL CHECK(code ~ '^[0-9]{4}([0-9]{2}([0-9]{2})?)?$'),
 description VARCHAR(300) NOT NULL CHECK(length(trim(description))>=3),
 uqc_code VARCHAR(12) CHECK(uqc_code IS NULL OR uqc_code ~ '^[A-Z0-9]{2,12}$'),
 effective_from DATE NOT NULL,effective_to DATE,
 source_authority VARCHAR(12) NOT NULL CHECK(source_authority IN ('cbic','gstn','nic','other')),
 source_reference VARCHAR(240) NOT NULL CHECK(length(trim(source_reference))>=4),
 status VARCHAR(16) NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review','approved','rejected')),
 requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,reviewed_at TIMESTAMPTZ,review_note VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id),UNIQUE(tenant_id,classification_type,code,effective_from),
 CHECK(effective_to IS NULL OR effective_to>=effective_from),
 CHECK((status='pending_review' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR (status IN ('approved','rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
 CHECK(review_note IS NULL OR length(trim(review_note))>=5)
);
CREATE TABLE finance.gst_hsn_sac_catalogue_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,catalogue_id UUID NOT NULL,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(16) NOT NULL CHECK(event_type IN ('created','approved','rejected')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(catalogue_id,tenant_id) REFERENCES finance.gst_hsn_sac_catalogue(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX gst_hsn_sac_catalogue_lookup_idx ON finance.gst_hsn_sac_catalogue(tenant_id,classification_type,code,status,effective_from,effective_to);
CREATE INDEX gst_hsn_sac_catalogue_events_idx ON finance.gst_hsn_sac_catalogue_events(tenant_id,catalogue_id,created_at DESC);
ALTER TABLE finance.gst_hsn_sac_catalogue ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_hsn_sac_catalogue FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_hsn_sac_catalogue_tenant ON finance.gst_hsn_sac_catalogue USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.gst_hsn_sac_catalogue_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_hsn_sac_catalogue_events FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_hsn_sac_catalogue_events_tenant ON finance.gst_hsn_sac_catalogue_events USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.guard_gst_hsn_sac_catalogue_transition_p475() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.tenant_id,NEW.classification_type,NEW.code,NEW.description,NEW.uqc_code,NEW.effective_from,NEW.effective_to,NEW.source_authority,NEW.source_reference,NEW.requested_by,NEW.created_at)
  IS DISTINCT FROM ROW(OLD.tenant_id,OLD.classification_type,OLD.code,OLD.description,OLD.uqc_code,OLD.effective_from,OLD.effective_to,OLD.source_authority,OLD.source_reference,OLD.requested_by,OLD.created_at)
 THEN RAISE EXCEPTION 'GST_HSN_SAC_CATALOGUE_SCOPE_IMMUTABLE'; END IF;
 IF OLD.status<>'pending_review' OR NEW.status NOT IN ('approved','rejected') OR NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL OR NEW.reviewed_by=OLD.requested_by
 THEN RAISE EXCEPTION 'GST_HSN_SAC_CATALOGUE_INVALID_TRANSITION'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER gst_hsn_sac_catalogue_transition_guard BEFORE UPDATE ON finance.gst_hsn_sac_catalogue FOR EACH ROW EXECUTE FUNCTION finance.guard_gst_hsn_sac_catalogue_transition_p475();
CREATE FUNCTION finance.reject_gst_hsn_sac_catalogue_event_mutation_p475() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'GST_HSN_SAC_CATALOGUE_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER gst_hsn_sac_catalogue_events_append_only BEFORE UPDATE OR DELETE ON finance.gst_hsn_sac_catalogue_events FOR EACH ROW EXECUTE FUNCTION finance.reject_gst_hsn_sac_catalogue_event_mutation_p475();
COMMIT;

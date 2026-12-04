BEGIN;
CREATE TABLE finance.gst_itc_utilization_previews(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,
 from_date DATE NOT NULL,to_date DATE NOT NULL,functional_currency_code CHAR(3) NOT NULL CHECK(functional_currency_code ~ '^[A-Z]{3}$'),
 snapshot_json JSONB NOT NULL CHECK(jsonb_typeof(snapshot_json)='object'),snapshot_sha256 CHAR(64) NOT NULL CHECK(snapshot_sha256 ~ '^[0-9a-f]{64}$'),
 opening_credit_evidence_reference VARCHAR(240) NOT NULL CHECK(length(trim(opening_credit_evidence_reference))>=4),
 idempotency_key VARCHAR(160) NOT NULL,request_fingerprint CHAR(64) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review','approved','rejected')),
 requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,reviewed_at TIMESTAMPTZ,review_note VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id),UNIQUE(tenant_id,idempotency_key),
 CHECK(to_date>=from_date AND to_date-from_date<=366),
 CHECK((status='pending_review' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR (status IN ('approved','rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
 CHECK(review_note IS NULL OR length(trim(review_note))>=5)
);
CREATE TABLE finance.gst_itc_utilization_preview_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,preview_id UUID NOT NULL,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(16) NOT NULL CHECK(event_type IN ('created','approved','rejected')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(preview_id,tenant_id) REFERENCES finance.gst_itc_utilization_previews(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX gst_itc_utilization_previews_period_idx ON finance.gst_itc_utilization_previews(tenant_id,from_date,to_date,status,created_at DESC);
CREATE INDEX gst_itc_utilization_preview_events_idx ON finance.gst_itc_utilization_preview_events(tenant_id,preview_id,created_at DESC);
ALTER TABLE finance.gst_itc_utilization_previews ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_itc_utilization_previews FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_itc_utilization_previews_tenant ON finance.gst_itc_utilization_previews USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.gst_itc_utilization_preview_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_itc_utilization_preview_events FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_itc_utilization_preview_events_tenant ON finance.gst_itc_utilization_preview_events USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.guard_gst_itc_utilization_preview_transition_p478() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.tenant_id,NEW.from_date,NEW.to_date,NEW.functional_currency_code,NEW.snapshot_json,NEW.snapshot_sha256,NEW.opening_credit_evidence_reference,NEW.idempotency_key,NEW.request_fingerprint,NEW.requested_by,NEW.created_at)
  IS DISTINCT FROM ROW(OLD.tenant_id,OLD.from_date,OLD.to_date,OLD.functional_currency_code,OLD.snapshot_json,OLD.snapshot_sha256,OLD.opening_credit_evidence_reference,OLD.idempotency_key,OLD.request_fingerprint,OLD.requested_by,OLD.created_at)
 THEN RAISE EXCEPTION 'GST_ITC_UTILIZATION_PREVIEW_SCOPE_IMMUTABLE'; END IF;
 IF OLD.status<>'pending_review' OR NEW.status NOT IN ('approved','rejected') OR NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL OR NEW.reviewed_by=OLD.requested_by
 THEN RAISE EXCEPTION 'GST_ITC_UTILIZATION_PREVIEW_INVALID_TRANSITION'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER gst_itc_utilization_preview_transition_guard BEFORE UPDATE ON finance.gst_itc_utilization_previews FOR EACH ROW EXECUTE FUNCTION finance.guard_gst_itc_utilization_preview_transition_p478();
CREATE FUNCTION finance.reject_gst_itc_utilization_preview_event_mutation_p478() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'GST_ITC_UTILIZATION_PREVIEW_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER gst_itc_utilization_preview_events_append_only BEFORE UPDATE OR DELETE ON finance.gst_itc_utilization_preview_events FOR EACH ROW EXECUTE FUNCTION finance.reject_gst_itc_utilization_preview_event_mutation_p478();
COMMIT;

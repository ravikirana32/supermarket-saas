BEGIN;
CREATE TABLE finance.gst_return_period_reviews(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,
 return_type VARCHAR(12) NOT NULL CHECK(return_type IN ('GSTR-1','GSTR-3B')),
 period_from DATE NOT NULL,period_to DATE NOT NULL,
 source_pack_sha256 CHAR(64) NOT NULL CHECK(source_pack_sha256 ~ '^[0-9a-f]{64}$'),
 source_pack_snapshot JSONB NOT NULL CHECK(jsonb_typeof(source_pack_snapshot)='object'),
 acknowledged_warnings JSONB NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(acknowledged_warnings)='array'),
 acknowledgement_note VARCHAR(500) NOT NULL CHECK(length(trim(acknowledgement_note))>=10),
 idempotency_key VARCHAR(160) NOT NULL,request_fingerprint CHAR(64) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review','approved','rejected')),
 requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,reviewed_at TIMESTAMPTZ,review_note VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id),UNIQUE(tenant_id,idempotency_key),
 CHECK(period_to>=period_from AND period_to-period_from<=366),
 CHECK((status='pending_review' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR (status IN ('approved','rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
 CHECK(review_note IS NULL OR length(trim(review_note))>=5)
);
CREATE UNIQUE INDEX gst_return_period_review_approved_snapshot_idx ON finance.gst_return_period_reviews(tenant_id,return_type,period_from,period_to,source_pack_sha256) WHERE status='approved';
ALTER TABLE finance.gst_return_submissions ADD COLUMN period_review_id UUID;
ALTER TABLE finance.gst_return_submissions ADD CONSTRAINT gst_return_submissions_period_review_fk
 FOREIGN KEY(period_review_id,tenant_id) REFERENCES finance.gst_return_period_reviews(id,tenant_id) ON DELETE RESTRICT;
CREATE INDEX gst_return_submissions_period_review_idx ON finance.gst_return_submissions(tenant_id,period_review_id) WHERE period_review_id IS NOT NULL;
CREATE FUNCTION finance.guard_gst_return_submission_period_review_p482() RETURNS trigger LANGUAGE plpgsql AS $
BEGIN
 IF NEW.period_review_id IS DISTINCT FROM OLD.period_review_id THEN RAISE EXCEPTION 'GST_RETURN_SUBMISSION_PERIOD_REVIEW_IMMUTABLE'; END IF;
 RETURN NEW;
END $;
CREATE TRIGGER gst_return_submission_period_review_guard BEFORE UPDATE ON finance.gst_return_submissions FOR EACH ROW EXECUTE FUNCTION finance.guard_gst_return_submission_period_review_p482();
CREATE TABLE finance.gst_return_period_review_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,review_id UUID NOT NULL,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(16) NOT NULL CHECK(event_type IN ('created','approved','rejected')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(review_id,tenant_id) REFERENCES finance.gst_return_period_reviews(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX gst_return_period_reviews_period_idx ON finance.gst_return_period_reviews(tenant_id,return_type,period_from,period_to,status,created_at DESC);
ALTER TABLE finance.gst_return_period_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_return_period_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_return_period_reviews_tenant ON finance.gst_return_period_reviews USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.gst_return_period_review_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_return_period_review_events FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_return_period_review_events_tenant ON finance.gst_return_period_review_events USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.guard_gst_return_period_review_transition_p482() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.tenant_id,NEW.return_type,NEW.period_from,NEW.period_to,NEW.source_pack_sha256,NEW.source_pack_snapshot,NEW.acknowledged_warnings,NEW.acknowledgement_note,NEW.idempotency_key,NEW.request_fingerprint,NEW.requested_by,NEW.created_at)
  IS DISTINCT FROM ROW(OLD.tenant_id,OLD.return_type,OLD.period_from,OLD.period_to,OLD.source_pack_sha256,OLD.source_pack_snapshot,OLD.acknowledged_warnings,OLD.acknowledgement_note,OLD.idempotency_key,OLD.request_fingerprint,OLD.requested_by,OLD.created_at)
 THEN RAISE EXCEPTION 'GST_RETURN_PERIOD_REVIEW_SCOPE_IMMUTABLE'; END IF;
 IF OLD.status<>'pending_review' OR NEW.status NOT IN ('approved','rejected') OR NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL OR NEW.reviewed_by=OLD.requested_by
 THEN RAISE EXCEPTION 'GST_RETURN_PERIOD_REVIEW_INVALID_TRANSITION'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER gst_return_period_review_transition_guard BEFORE UPDATE ON finance.gst_return_period_reviews FOR EACH ROW EXECUTE FUNCTION finance.guard_gst_return_period_review_transition_p482();
CREATE FUNCTION finance.reject_gst_return_period_review_event_mutation_p482() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'GST_RETURN_PERIOD_REVIEW_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER gst_return_period_review_events_append_only BEFORE UPDATE OR DELETE ON finance.gst_return_period_review_events FOR EACH ROW EXECUTE FUNCTION finance.reject_gst_return_period_review_event_mutation_p482();
COMMIT;

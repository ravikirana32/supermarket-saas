BEGIN;
CREATE TABLE finance.gst_return_submission_receipts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,submission_id UUID NOT NULL,
 provider_reference VARCHAR(160) NOT NULL CHECK(length(trim(provider_reference))>=3),
 acknowledgement_number VARCHAR(160),acknowledgement_date TIMESTAMPTZ,
 provider_status VARCHAR(20) NOT NULL CHECK(provider_status IN ('accepted','rejected','processing','unknown')),
 response_sha256 CHAR(64) NOT NULL CHECK(response_sha256 ~ '^[0-9a-f]{64}$'),
 evidence_reference VARCHAR(240) NOT NULL CHECK(length(trim(evidence_reference))>=4),
 operator_note VARCHAR(500) NOT NULL CHECK(length(trim(operator_note))>=5),
 idempotency_key VARCHAR(160) NOT NULL,request_fingerprint CHAR(64) NOT NULL,
 status VARCHAR(24) NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review','recorded_unverified','rejected')),
 submitted_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,reviewed_at TIMESTAMPTZ,review_note VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id),UNIQUE(tenant_id,idempotency_key),
 FOREIGN KEY(submission_id,tenant_id) REFERENCES finance.gst_return_submissions(id,tenant_id) ON DELETE RESTRICT,
 CHECK((status='pending_review' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR
       (status IN ('recorded_unverified','rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
 CHECK(review_note IS NULL OR length(trim(review_note))>=5)
);
CREATE TABLE finance.gst_return_submission_receipt_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,receipt_id UUID NOT NULL,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(20) NOT NULL CHECK(event_type IN ('captured','reviewed_unverified','rejected')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(receipt_id,tenant_id) REFERENCES finance.gst_return_submission_receipts(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX gst_return_submission_receipts_idx ON finance.gst_return_submission_receipts(tenant_id,submission_id,created_at DESC);
CREATE INDEX gst_return_submission_receipt_events_idx ON finance.gst_return_submission_receipt_events(tenant_id,receipt_id,created_at DESC);
ALTER TABLE finance.gst_return_submission_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_return_submission_receipts FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_return_submission_receipts_tenant ON finance.gst_return_submission_receipts USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.gst_return_submission_receipt_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_return_submission_receipt_events FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_return_submission_receipt_events_tenant ON finance.gst_return_submission_receipt_events USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.guard_gst_return_submission_receipt_transition_p474() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.tenant_id,NEW.submission_id,NEW.provider_reference,NEW.acknowledgement_number,NEW.acknowledgement_date,NEW.provider_status,NEW.response_sha256,NEW.evidence_reference,NEW.operator_note,NEW.submitted_by,NEW.created_at)
  IS DISTINCT FROM ROW(OLD.tenant_id,OLD.submission_id,OLD.provider_reference,OLD.acknowledgement_number,OLD.acknowledgement_date,OLD.provider_status,OLD.response_sha256,OLD.evidence_reference,OLD.operator_note,OLD.submitted_by,OLD.created_at)
 THEN RAISE EXCEPTION 'GST_RETURN_SUBMISSION_RECEIPT_SCOPE_IMMUTABLE'; END IF;
 IF OLD.status<>'pending_review' OR NEW.status NOT IN ('recorded_unverified','rejected') OR NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL OR NEW.reviewed_by=OLD.submitted_by
 THEN RAISE EXCEPTION 'GST_RETURN_SUBMISSION_RECEIPT_INVALID_TRANSITION'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER gst_return_submission_receipt_transition_guard BEFORE UPDATE ON finance.gst_return_submission_receipts FOR EACH ROW EXECUTE FUNCTION finance.guard_gst_return_submission_receipt_transition_p474();
CREATE FUNCTION finance.reject_gst_return_submission_receipt_event_mutation_p474() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'GST_RETURN_SUBMISSION_RECEIPT_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER gst_return_submission_receipt_events_append_only BEFORE UPDATE OR DELETE ON finance.gst_return_submission_receipt_events FOR EACH ROW EXECUTE FUNCTION finance.reject_gst_return_submission_receipt_event_mutation_p474();
COMMIT;

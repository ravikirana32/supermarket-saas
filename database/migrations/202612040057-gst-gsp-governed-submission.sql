BEGIN;
CREATE TABLE finance.gst_gsp_connector_configs(
 id UUID PRIMARY KEY,tenant_id UUID NOT NULL,provider_code VARCHAR(40) NOT NULL CHECK(provider_code ~ '^[a-z][a-z0-9_-]{1,39}$'),
 display_name VARCHAR(120) NOT NULL CHECK(length(trim(display_name))>=3),base_url TEXT NOT NULL,
 api_version VARCHAR(40),client_id_masked VARCHAR(120) NOT NULL,
 credentials_ciphertext BYTEA NOT NULL,credentials_iv BYTEA NOT NULL CHECK(octet_length(credentials_iv)=12),
 credentials_auth_tag BYTEA NOT NULL CHECK(octet_length(credentials_auth_tag)=16),
 status VARCHAR(16) NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review','approved','rejected','disabled')),
 created_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,reviewed_at TIMESTAMPTZ,review_note VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id),
 CHECK((status='pending_review' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR
       (status IN ('approved','rejected','disabled') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
 CHECK(review_note IS NULL OR length(trim(review_note))>=5)
);
CREATE UNIQUE INDEX gst_gsp_one_approved_connector_per_tenant ON finance.gst_gsp_connector_configs(tenant_id) WHERE status='approved';
CREATE TABLE finance.gst_gsp_connector_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,connector_id UUID NOT NULL,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(20) NOT NULL CHECK(event_type IN ('created','approved','rejected','disabled')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(connector_id,tenant_id) REFERENCES finance.gst_gsp_connector_configs(id,tenant_id) ON DELETE RESTRICT
);
CREATE TABLE finance.gst_return_submissions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,connector_id UUID NOT NULL,
 return_type VARCHAR(12) NOT NULL CHECK(return_type IN ('GSTR-1','GSTR-3B')),
 period_from DATE NOT NULL,period_to DATE NOT NULL,payload_snapshot JSONB NOT NULL CHECK(jsonb_typeof(payload_snapshot)='object'),
 payload_sha256 CHAR(64) NOT NULL CHECK(payload_sha256 ~ '^[0-9a-f]{64}$'),
 status VARCHAR(32) NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review','approved_waiting_transport','rejected')),
 transport_status VARCHAR(24) NOT NULL DEFAULT 'disabled' CHECK(transport_status='disabled'),
 idempotency_key VARCHAR(160) NOT NULL,request_fingerprint CHAR(64) NOT NULL,
 requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,reviewed_at TIMESTAMPTZ,review_note VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,idempotency_key),UNIQUE(id,tenant_id),
 FOREIGN KEY(connector_id,tenant_id) REFERENCES finance.gst_gsp_connector_configs(id,tenant_id) ON DELETE RESTRICT,
 CHECK(period_to>=period_from AND period_to-period_from<=366),
 CHECK((status='pending_review' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR
       (status IN ('approved_waiting_transport','rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
 CHECK(review_note IS NULL OR length(trim(review_note))>=5)
);
CREATE TABLE finance.gst_return_submission_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,submission_id UUID NOT NULL,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(20) NOT NULL CHECK(event_type IN ('prepared','approved','rejected')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(submission_id,tenant_id) REFERENCES finance.gst_return_submissions(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX gst_return_submissions_tenant_period_idx ON finance.gst_return_submissions(tenant_id,return_type,period_from DESC,created_at DESC);
CREATE INDEX gst_return_submission_events_idx ON finance.gst_return_submission_events(tenant_id,submission_id,created_at DESC);
DO $$
DECLARE t TEXT;
BEGIN
 FOREACH t IN ARRAY ARRAY['gst_gsp_connector_configs','gst_gsp_connector_events','gst_return_submissions','gst_return_submission_events'] LOOP
  EXECUTE format('ALTER TABLE finance.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE finance.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON finance.%I USING (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant',t);
 END LOOP;
END $$;
CREATE FUNCTION finance.guard_gst_gsp_connector_transition_p473() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.tenant_id,NEW.provider_code,NEW.display_name,NEW.base_url,NEW.api_version,NEW.client_id_masked,NEW.credentials_ciphertext,NEW.credentials_iv,NEW.credentials_auth_tag,NEW.created_by,NEW.created_at)
  IS DISTINCT FROM ROW(OLD.tenant_id,OLD.provider_code,OLD.display_name,OLD.base_url,OLD.api_version,OLD.client_id_masked,OLD.credentials_ciphertext,OLD.credentials_iv,OLD.credentials_auth_tag,OLD.created_by,OLD.created_at)
 THEN RAISE EXCEPTION 'GST_GSP_CONNECTOR_SCOPE_IMMUTABLE'; END IF;
 IF NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL OR NEW.reviewed_by=OLD.created_by THEN RAISE EXCEPTION 'GST_GSP_CONNECTOR_INVALID_REVIEWER'; END IF;
 IF NOT ((OLD.status='pending_review' AND NEW.status IN ('approved','rejected')) OR (OLD.status='approved' AND NEW.status='disabled'))
 THEN RAISE EXCEPTION 'GST_GSP_CONNECTOR_INVALID_TRANSITION'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER gst_gsp_connector_transition_guard BEFORE UPDATE ON finance.gst_gsp_connector_configs FOR EACH ROW EXECUTE FUNCTION finance.guard_gst_gsp_connector_transition_p473();
CREATE FUNCTION finance.guard_gst_return_submission_transition_p473() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.tenant_id,NEW.connector_id,NEW.return_type,NEW.period_from,NEW.period_to,NEW.payload_snapshot,NEW.payload_sha256,NEW.transport_status,NEW.idempotency_key,NEW.request_fingerprint,NEW.requested_by,NEW.created_at)
  IS DISTINCT FROM ROW(OLD.tenant_id,OLD.connector_id,OLD.return_type,OLD.period_from,OLD.period_to,OLD.payload_snapshot,OLD.payload_sha256,OLD.transport_status,OLD.idempotency_key,OLD.request_fingerprint,OLD.requested_by,OLD.created_at)
 THEN RAISE EXCEPTION 'GST_RETURN_SUBMISSION_SCOPE_IMMUTABLE'; END IF;
 IF OLD.status<>'pending_review' OR NEW.status NOT IN ('approved_waiting_transport','rejected') OR NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL OR NEW.reviewed_by=OLD.requested_by
 THEN RAISE EXCEPTION 'GST_RETURN_SUBMISSION_INVALID_TRANSITION'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER gst_return_submission_transition_guard BEFORE UPDATE ON finance.gst_return_submissions FOR EACH ROW EXECUTE FUNCTION finance.guard_gst_return_submission_transition_p473();
CREATE FUNCTION finance.reject_gst_gsp_event_mutation_p473() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'GST_GSP_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER gst_gsp_connector_events_append_only BEFORE UPDATE OR DELETE ON finance.gst_gsp_connector_events FOR EACH ROW EXECUTE FUNCTION finance.reject_gst_gsp_event_mutation_p473();
CREATE TRIGGER gst_return_submission_events_append_only BEFORE UPDATE OR DELETE ON finance.gst_return_submission_events FOR EACH ROW EXECUTE FUNCTION finance.reject_gst_gsp_event_mutation_p473();
COMMIT;

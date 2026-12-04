BEGIN;
ALTER TABLE billing.bill_lines ADD COLUMN hsn_sac_source VARCHAR(32) NOT NULL DEFAULT 'unclassified';
ALTER TABLE commerce.order_lines ADD COLUMN hsn_sac_source VARCHAR(32) NOT NULL DEFAULT 'unclassified';
UPDATE billing.bill_lines SET hsn_sac_source='catalogue_snapshot' WHERE hsn_sac_code IS NOT NULL;
UPDATE commerce.order_lines SET hsn_sac_source='catalogue_snapshot' WHERE hsn_sac_code IS NOT NULL;
ALTER TABLE billing.bill_lines ADD CONSTRAINT bill_lines_hsn_sac_source_check
 CHECK(hsn_sac_source IN ('unclassified','catalogue_snapshot','catalogue_backfill_reviewed'));
ALTER TABLE commerce.order_lines ADD CONSTRAINT order_lines_hsn_sac_source_check
 CHECK(hsn_sac_source IN ('unclassified','catalogue_snapshot','catalogue_backfill_reviewed'));

CREATE TABLE finance.gst_hsn_backfill_requests(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,
 from_date DATE NOT NULL,to_date DATE NOT NULL,reason VARCHAR(500) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 candidate_count INTEGER NOT NULL CHECK(candidate_count BETWEEN 1 AND 1000),
 requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
 reviewed_at TIMESTAMPTZ,review_note VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(to_date>=from_date AND to_date<=from_date+366),
 CHECK((status='pending' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR
       (status IN ('approved','rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
 UNIQUE(id,tenant_id)
);
CREATE TABLE finance.gst_hsn_backfill_items(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,request_id UUID NOT NULL,
 source_type VARCHAR(12) NOT NULL CHECK(source_type IN ('pos','ecommerce')),
 line_id UUID NOT NULL,product_id UUID NOT NULL,proposed_code VARCHAR(8) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(request_id,tenant_id) REFERENCES finance.gst_hsn_backfill_requests(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(product_id,tenant_id) REFERENCES catalogue.products(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,request_id,source_type,line_id)
);
CREATE TABLE finance.gst_hsn_backfill_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,request_id UUID NOT NULL,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(16) NOT NULL CHECK(event_type IN ('requested','approved','rejected')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(request_id,tenant_id) REFERENCES finance.gst_hsn_backfill_requests(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX gst_hsn_backfill_requests_tenant_idx ON finance.gst_hsn_backfill_requests(tenant_id,status,created_at DESC);
CREATE INDEX gst_hsn_backfill_items_request_idx ON finance.gst_hsn_backfill_items(tenant_id,request_id,source_type);
ALTER TABLE finance.gst_hsn_backfill_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_hsn_backfill_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_hsn_backfill_requests_tenant ON finance.gst_hsn_backfill_requests
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.gst_hsn_backfill_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_hsn_backfill_items FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_hsn_backfill_items_tenant ON finance.gst_hsn_backfill_items
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.gst_hsn_backfill_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_hsn_backfill_events FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_hsn_backfill_events_tenant ON finance.gst_hsn_backfill_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.guard_gst_hsn_backfill_item_immutable_p449() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'GST_HSN_BACKFILL_ITEMS_IMMUTABLE'; END $$;
CREATE TRIGGER gst_hsn_backfill_items_immutable BEFORE UPDATE OR DELETE ON finance.gst_hsn_backfill_items
 FOR EACH ROW EXECUTE FUNCTION finance.guard_gst_hsn_backfill_item_immutable_p449();
CREATE FUNCTION finance.guard_gst_hsn_backfill_event_immutable_p449() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'GST_HSN_BACKFILL_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER gst_hsn_backfill_events_append_only BEFORE UPDATE OR DELETE ON finance.gst_hsn_backfill_events
 FOR EACH ROW EXECUTE FUNCTION finance.guard_gst_hsn_backfill_event_immutable_p449();
CREATE FUNCTION finance.guard_gst_hsn_backfill_request_transition_p449() RETURNS trigger LANGUAGE plpgsql AS $
BEGIN
 IF ROW(NEW.tenant_id,NEW.from_date,NEW.to_date,NEW.reason,NEW.candidate_count,NEW.requested_by,NEW.created_at)
  IS DISTINCT FROM ROW(OLD.tenant_id,OLD.from_date,OLD.to_date,OLD.reason,OLD.candidate_count,OLD.requested_by,OLD.created_at)
 THEN RAISE EXCEPTION 'GST_HSN_BACKFILL_REQUEST_SCOPE_IMMUTABLE'; END IF;
 IF OLD.status<>'pending' OR NEW.status NOT IN ('approved','rejected') OR NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL OR NEW.review_note IS NULL
 THEN RAISE EXCEPTION 'GST_HSN_BACKFILL_REQUEST_INVALID_TRANSITION'; END IF;
 RETURN NEW;
END $;
CREATE TRIGGER gst_hsn_backfill_request_transition_guard BEFORE UPDATE ON finance.gst_hsn_backfill_requests
 FOR EACH ROW EXECUTE FUNCTION finance.guard_gst_hsn_backfill_request_transition_p449();
COMMIT;

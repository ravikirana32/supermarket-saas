BEGIN;
CREATE TABLE finance.supplier_invoice_rcm_reviews(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,invoice_line_id UUID NOT NULL,
 decision VARCHAR(24) NOT NULL CHECK(decision IN ('applicable','not_applicable')),
 reviewed_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now(),note VARCHAR(500) NOT NULL CHECK(length(trim(note))>=5),
 UNIQUE(tenant_id,invoice_line_id),
 FOREIGN KEY(invoice_line_id,tenant_id) REFERENCES finance.supplier_invoice_lines(id,tenant_id) ON DELETE RESTRICT
);
CREATE TABLE finance.supplier_invoice_rcm_review_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,review_id UUID NOT NULL,
 invoice_line_id UUID NOT NULL,actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('reviewed_applicable','reviewed_not_applicable')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(review_id) REFERENCES finance.supplier_invoice_rcm_reviews(id) ON DELETE RESTRICT,
 FOREIGN KEY(invoice_line_id,tenant_id) REFERENCES finance.supplier_invoice_lines(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX supplier_invoice_rcm_reviews_tenant_idx ON finance.supplier_invoice_rcm_reviews(tenant_id,reviewed_at DESC);
CREATE INDEX supplier_invoice_rcm_review_events_line_idx ON finance.supplier_invoice_rcm_review_events(tenant_id,invoice_line_id,created_at DESC);
ALTER TABLE finance.supplier_invoice_rcm_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_invoice_rcm_reviews FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_rcm_reviews_tenant ON finance.supplier_invoice_rcm_reviews
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.supplier_invoice_rcm_review_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_invoice_rcm_review_events FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_rcm_review_events_tenant ON finance.supplier_invoice_rcm_review_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.reject_supplier_invoice_rcm_review_mutation_p453() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SUPPLIER_INVOICE_RCM_REVIEWS_IMMUTABLE'; END $$;
CREATE TRIGGER supplier_invoice_rcm_reviews_immutable BEFORE UPDATE OR DELETE ON finance.supplier_invoice_rcm_reviews
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_invoice_rcm_review_mutation_p453();
CREATE FUNCTION finance.reject_supplier_invoice_rcm_review_event_mutation_p453() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SUPPLIER_INVOICE_RCM_REVIEW_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER supplier_invoice_rcm_review_events_append_only BEFORE UPDATE OR DELETE ON finance.supplier_invoice_rcm_review_events
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_invoice_rcm_review_event_mutation_p453();
COMMIT;

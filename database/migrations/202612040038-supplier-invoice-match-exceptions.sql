BEGIN;
CREATE TABLE finance.supplier_invoice_match_exceptions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 invoice_id UUID NOT NULL REFERENCES finance.supplier_invoices(id) ON DELETE RESTRICT,
 invoice_line_id UUID NOT NULL REFERENCES finance.supplier_invoice_lines(id) ON DELETE RESTRICT,
 match_type VARCHAR(20) NOT NULL CHECK(match_type IN ('purchase_order','grn')),
 source_match_id UUID NOT NULL,
 po_line_id UUID,
 receipt_line_id UUID,
 currency_code CHAR(3) NOT NULL,
 variance_minor BIGINT NOT NULL CHECK(variance_minor<>0),
 status VARCHAR(24) NOT NULL DEFAULT 'pending_review' CHECK(status IN ('pending_review','accepted','rejected','credit_note_required','disputed')),
 opened_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 resolved_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
 resolved_at TIMESTAMPTZ,
 resolution_note VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,match_type,source_match_id),
 CHECK((status='pending_review' AND resolved_by IS NULL AND resolved_at IS NULL)
    OR (status<>'pending_review' AND resolved_by IS NOT NULL AND resolved_at IS NOT NULL))
);
CREATE TABLE finance.supplier_invoice_match_exception_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 exception_id UUID NOT NULL REFERENCES finance.supplier_invoice_match_exceptions(id) ON DELETE RESTRICT,
 actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(32) NOT NULL CHECK(event_type IN ('opened','accepted','rejected','credit_note_required','disputed')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX supplier_invoice_match_exceptions_status_idx ON finance.supplier_invoice_match_exceptions(tenant_id,status,opened_at DESC);
CREATE INDEX supplier_invoice_match_exceptions_invoice_idx ON finance.supplier_invoice_match_exceptions(tenant_id,invoice_id,invoice_line_id);
ALTER TABLE finance.supplier_invoice_match_exceptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_invoice_match_exceptions FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_match_exceptions_tenant ON finance.supplier_invoice_match_exceptions
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.supplier_invoice_match_exception_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_invoice_match_exception_events FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_match_exception_events_tenant ON finance.supplier_invoice_match_exception_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
-- Backfill existing purchase-order price discrepancies into the maker-checker queue.
INSERT INTO finance.supplier_invoice_match_exceptions(tenant_id,invoice_id,invoice_line_id,match_type,source_match_id,po_line_id,currency_code,variance_minor,status,opened_by)
SELECT i.tenant_id,i.id,l.id,'purchase_order',l.id,l.purchase_order_line_id,i.currency_code,l.variance_minor,'pending_review',i.created_by
FROM finance.supplier_invoice_lines l JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
WHERE l.purchase_order_line_id IS NOT NULL AND COALESCE(l.variance_minor,0)<>0 AND l.variance_status='matched'
ON CONFLICT(tenant_id,match_type,source_match_id) DO NOTHING;
-- Backfill existing GRN price discrepancies.
INSERT INTO finance.supplier_invoice_match_exceptions(tenant_id,invoice_id,invoice_line_id,match_type,source_match_id,po_line_id,receipt_line_id,currency_code,variance_minor,status,opened_by)
SELECT i.tenant_id,i.id,m.invoice_line_id,'grn',m.id,m.po_line_id,m.receipt_line_id,i.currency_code,m.variance_minor,'pending_review',m.created_by
FROM procurement.supplier_invoice_receipt_matches m
JOIN finance.supplier_invoice_lines l ON l.id=m.invoice_line_id AND l.tenant_id=m.tenant_id
JOIN finance.supplier_invoices i ON i.id=l.invoice_id AND i.tenant_id=l.tenant_id
WHERE m.status='price_discrepancy' AND m.variance_minor<>0
ON CONFLICT(tenant_id,match_type,source_match_id) DO NOTHING;
INSERT INTO finance.supplier_invoice_match_exception_events(tenant_id,exception_id,actor_user_id,event_type,metadata)
SELECT tenant_id,id,opened_by,'opened',jsonb_build_object('backfilled',true,'matchType',match_type,'varianceMinor',variance_minor::text)
FROM finance.supplier_invoice_match_exceptions;
CREATE FUNCTION finance.reject_supplier_invoice_match_exception_event_mutation_p440() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SUPPLIER_INVOICE_MATCH_EXCEPTION_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER supplier_invoice_match_exception_events_append_only BEFORE UPDATE OR DELETE
 ON finance.supplier_invoice_match_exception_events FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_invoice_match_exception_event_mutation_p440();
COMMIT;

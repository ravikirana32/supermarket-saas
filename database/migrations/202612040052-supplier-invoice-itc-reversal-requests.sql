BEGIN;
CREATE TABLE finance.supplier_invoice_itc_reversal_requests(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,invoice_line_id UUID NOT NULL,
 reason_code VARCHAR(32) NOT NULL CHECK(reason_code IN ('blocked_credit','supplier_unpaid_180_days','goods_returned','supplier_credit_note','other')),
 cgst_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(cgst_minor>=0),
 sgst_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(sgst_minor>=0),
 igst_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(igst_minor>=0),
 cess_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(cess_minor>=0),
 total_minor NUMERIC(20,0) NOT NULL CHECK(total_minor>0),
 evidence_reference VARCHAR(240) NOT NULL CHECK(length(trim(evidence_reference))>=4),
 note VARCHAR(500) NOT NULL CHECK(length(trim(note))>=5),
 status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,reviewed_at TIMESTAMPTZ,review_note VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(total_minor=cgst_minor+sgst_minor+igst_minor+cess_minor),
 CHECK((status='pending' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR
       (status IN ('approved','rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
 FOREIGN KEY(invoice_line_id,tenant_id) REFERENCES finance.supplier_invoice_lines(id,tenant_id) ON DELETE RESTRICT
);
CREATE TABLE finance.supplier_invoice_itc_reversal_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,request_id UUID NOT NULL,
 invoice_line_id UUID NOT NULL,actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('requested','approved','rejected')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(request_id) REFERENCES finance.supplier_invoice_itc_reversal_requests(id) ON DELETE RESTRICT,
 FOREIGN KEY(invoice_line_id,tenant_id) REFERENCES finance.supplier_invoice_lines(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX supplier_invoice_itc_reversal_requests_tenant_idx ON finance.supplier_invoice_itc_reversal_requests(tenant_id,status,created_at DESC);
ALTER TABLE finance.supplier_invoice_itc_reversal_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_invoice_itc_reversal_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_itc_reversal_requests_tenant ON finance.supplier_invoice_itc_reversal_requests
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.supplier_invoice_itc_reversal_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_invoice_itc_reversal_events FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_itc_reversal_events_tenant ON finance.supplier_invoice_itc_reversal_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.guard_supplier_invoice_itc_reversal_transition_p465() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF ROW(NEW.tenant_id,NEW.invoice_line_id,NEW.reason_code,NEW.cgst_minor,NEW.sgst_minor,NEW.igst_minor,NEW.cess_minor,NEW.total_minor,NEW.evidence_reference,NEW.note,NEW.requested_by,NEW.created_at)
  IS DISTINCT FROM ROW(OLD.tenant_id,OLD.invoice_line_id,OLD.reason_code,OLD.cgst_minor,OLD.sgst_minor,OLD.igst_minor,OLD.cess_minor,OLD.total_minor,OLD.evidence_reference,OLD.note,OLD.requested_by,OLD.created_at)
 THEN RAISE EXCEPTION 'SUPPLIER_INVOICE_ITC_REVERSAL_SCOPE_IMMUTABLE'; END IF;
 IF OLD.status<>'pending' OR NEW.status NOT IN ('approved','rejected') OR NEW.reviewed_by IS NULL OR NEW.reviewed_at IS NULL
 THEN RAISE EXCEPTION 'SUPPLIER_INVOICE_ITC_REVERSAL_INVALID_TRANSITION'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER supplier_invoice_itc_reversal_transition_guard BEFORE UPDATE ON finance.supplier_invoice_itc_reversal_requests
 FOR EACH ROW EXECUTE FUNCTION finance.guard_supplier_invoice_itc_reversal_transition_p465();
CREATE FUNCTION finance.reject_supplier_invoice_itc_reversal_event_mutation_p465() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SUPPLIER_INVOICE_ITC_REVERSAL_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER supplier_invoice_itc_reversal_events_append_only BEFORE UPDATE OR DELETE ON finance.supplier_invoice_itc_reversal_events
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_invoice_itc_reversal_event_mutation_p465();
COMMIT;

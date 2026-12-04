BEGIN;
ALTER TABLE finance.supplier_invoice_itc_reversal_requests
 ADD CONSTRAINT supplier_invoice_itc_reversal_requests_id_tenant_unique UNIQUE(id,tenant_id);
CREATE TABLE finance.supplier_invoice_itc_reversal_postings(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,request_id UUID NOT NULL,invoice_line_id UUID NOT NULL,
 journal_entry_id UUID NOT NULL,journal_number VARCHAR(40) NOT NULL,posting_date DATE NOT NULL,
 functional_currency_code CHAR(3) NOT NULL,amount_functional_minor NUMERIC(20,0) NOT NULL CHECK(amount_functional_minor>0),
 offset_account_code VARCHAR(24) NOT NULL,posted_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 note VARCHAR(500) NOT NULL CHECK(length(trim(note))>=5),posted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,request_id),UNIQUE(tenant_id,journal_entry_id),UNIQUE(id,tenant_id),
 FOREIGN KEY(request_id,tenant_id) REFERENCES finance.supplier_invoice_itc_reversal_requests(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(invoice_line_id,tenant_id) REFERENCES finance.supplier_invoice_lines(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(journal_entry_id) REFERENCES finance.journal_entries(id) ON DELETE RESTRICT
);
CREATE TABLE finance.supplier_invoice_itc_reversal_posting_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,posting_id UUID NOT NULL,request_id UUID NOT NULL,
 invoice_line_id UUID NOT NULL,journal_entry_id UUID NOT NULL,actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('journal_posted')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(posting_id,tenant_id) REFERENCES finance.supplier_invoice_itc_reversal_postings(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(request_id,tenant_id) REFERENCES finance.supplier_invoice_itc_reversal_requests(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(invoice_line_id,tenant_id) REFERENCES finance.supplier_invoice_lines(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(journal_entry_id) REFERENCES finance.journal_entries(id) ON DELETE RESTRICT
);
CREATE INDEX supplier_invoice_itc_reversal_postings_tenant_idx ON finance.supplier_invoice_itc_reversal_postings(tenant_id,posted_at DESC);
ALTER TABLE finance.supplier_invoice_itc_reversal_postings ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_invoice_itc_reversal_postings FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_itc_reversal_postings_tenant ON finance.supplier_invoice_itc_reversal_postings
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.supplier_invoice_itc_reversal_posting_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_invoice_itc_reversal_posting_events FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_itc_reversal_posting_events_tenant ON finance.supplier_invoice_itc_reversal_posting_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.reject_supplier_invoice_itc_reversal_posting_mutation_p466() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SUPPLIER_INVOICE_ITC_REVERSAL_POSTINGS_IMMUTABLE'; END $$;
CREATE TRIGGER supplier_invoice_itc_reversal_postings_immutable BEFORE UPDATE OR DELETE ON finance.supplier_invoice_itc_reversal_postings
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_invoice_itc_reversal_posting_mutation_p466();
CREATE FUNCTION finance.reject_supplier_invoice_itc_reversal_posting_event_mutation_p466() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SUPPLIER_INVOICE_ITC_REVERSAL_POSTING_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER supplier_invoice_itc_reversal_posting_events_append_only BEFORE UPDATE OR DELETE ON finance.supplier_invoice_itc_reversal_posting_events
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_invoice_itc_reversal_posting_event_mutation_p466();
COMMIT;

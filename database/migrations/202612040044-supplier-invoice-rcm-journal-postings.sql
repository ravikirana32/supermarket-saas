BEGIN;
CREATE TABLE finance.supplier_invoice_rcm_journal_postings(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,assessment_id UUID NOT NULL,
 journal_entry_id UUID NOT NULL,posted_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 posted_at TIMESTAMPTZ NOT NULL DEFAULT now(),currency_code CHAR(3) NOT NULL,
 total_tax_minor NUMERIC(20,0) NOT NULL CHECK(total_tax_minor>0),
 UNIQUE(tenant_id,assessment_id),UNIQUE(journal_entry_id),
 FOREIGN KEY(assessment_id) REFERENCES finance.supplier_invoice_rcm_assessments(id) ON DELETE RESTRICT,
 FOREIGN KEY(journal_entry_id) REFERENCES finance.journal_entries(id) ON DELETE RESTRICT
);
CREATE TABLE finance.supplier_invoice_rcm_journal_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,posting_id UUID NOT NULL,
 assessment_id UUID NOT NULL,journal_entry_id UUID NOT NULL,actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('journal_posted')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(posting_id) REFERENCES finance.supplier_invoice_rcm_journal_postings(id) ON DELETE RESTRICT,
 FOREIGN KEY(assessment_id) REFERENCES finance.supplier_invoice_rcm_assessments(id) ON DELETE RESTRICT,
 FOREIGN KEY(journal_entry_id) REFERENCES finance.journal_entries(id) ON DELETE RESTRICT
);
CREATE INDEX supplier_invoice_rcm_journal_postings_tenant_idx ON finance.supplier_invoice_rcm_journal_postings(tenant_id,posted_at DESC);
ALTER TABLE finance.supplier_invoice_rcm_journal_postings ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_invoice_rcm_journal_postings FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_rcm_journal_postings_tenant ON finance.supplier_invoice_rcm_journal_postings
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.supplier_invoice_rcm_journal_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_invoice_rcm_journal_events FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_rcm_journal_events_tenant ON finance.supplier_invoice_rcm_journal_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.reject_supplier_invoice_rcm_journal_mutation_p455() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SUPPLIER_INVOICE_RCM_JOURNAL_POSTINGS_IMMUTABLE'; END $$;
CREATE TRIGGER supplier_invoice_rcm_journal_postings_immutable BEFORE UPDATE OR DELETE ON finance.supplier_invoice_rcm_journal_postings
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_invoice_rcm_journal_mutation_p455();
CREATE FUNCTION finance.reject_supplier_invoice_rcm_journal_event_mutation_p455() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SUPPLIER_INVOICE_RCM_JOURNAL_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER supplier_invoice_rcm_journal_events_append_only BEFORE UPDATE OR DELETE ON finance.supplier_invoice_rcm_journal_events
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_invoice_rcm_journal_event_mutation_p455();
COMMIT;

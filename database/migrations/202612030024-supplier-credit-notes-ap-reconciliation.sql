BEGIN;
CREATE TABLE finance.supplier_credit_notes(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,supplier_invoice_id UUID NOT NULL,
 credit_note_number VARCHAR(100) NOT NULL,credit_date DATE NOT NULL,currency_code CHAR(3) NOT NULL,
 subtotal_minor BIGINT NOT NULL CHECK(subtotal_minor>0),input_tax_minor BIGINT NOT NULL CHECK(input_tax_minor>=0),
 total_minor BIGINT NOT NULL CHECK(total_minor=subtotal_minor+input_tax_minor),
 functional_total_minor BIGINT NOT NULL CHECK(functional_total_minor>0),
 reason VARCHAR(500) NOT NULL,status VARCHAR(16) NOT NULL CHECK(status='posted'),
 idempotency_key VARCHAR(120) NOT NULL,request_fingerprint CHAR(64) NOT NULL,
 journal_entry_id UUID,created_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(supplier_invoice_id,tenant_id) REFERENCES finance.supplier_invoices(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(journal_entry_id,tenant_id) REFERENCES finance.journal_entries(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key),UNIQUE(tenant_id,credit_note_number),UNIQUE(id,tenant_id)
);
CREATE TABLE finance.supplier_credit_note_lines(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,credit_note_id UUID NOT NULL,
 invoice_line_id UUID NOT NULL,receipt_match_id UUID NOT NULL,credited_quantity NUMERIC(18,3) NOT NULL CHECK(credited_quantity>0),
 taxable_minor BIGINT NOT NULL CHECK(taxable_minor>0),tax_minor BIGINT NOT NULL CHECK(tax_minor>=0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(credit_note_id,tenant_id) REFERENCES finance.supplier_credit_notes(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(invoice_line_id,tenant_id) REFERENCES finance.supplier_invoice_lines(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(receipt_match_id,tenant_id) REFERENCES procurement.supplier_invoice_receipt_matches(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,credit_note_id,receipt_match_id),UNIQUE(id,tenant_id)
);
CREATE INDEX supplier_credit_notes_invoice_idx ON finance.supplier_credit_notes(tenant_id,supplier_invoice_id,credit_date DESC);
CREATE INDEX supplier_credit_note_lines_match_idx ON finance.supplier_credit_note_lines(tenant_id,receipt_match_id);
ALTER TABLE finance.supplier_credit_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_credit_notes FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_credit_notes_tenant_isolation ON finance.supplier_credit_notes
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.supplier_credit_note_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_credit_note_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_credit_note_lines_tenant_isolation ON finance.supplier_credit_note_lines
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION finance.reject_supplier_credit_note_mutation_p323() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'posted supplier credit note evidence is immutable'; END; $$;
CREATE TRIGGER supplier_credit_notes_immutable_p323 BEFORE UPDATE OR DELETE ON finance.supplier_credit_notes
 FOR EACH ROW WHEN (OLD.journal_entry_id IS NOT NULL OR TG_OP='DELETE')
 EXECUTE FUNCTION finance.reject_supplier_credit_note_mutation_p323();
CREATE TRIGGER supplier_credit_note_lines_immutable_p323 BEFORE UPDATE OR DELETE ON finance.supplier_credit_note_lines
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_credit_note_mutation_p323();
COMMIT;

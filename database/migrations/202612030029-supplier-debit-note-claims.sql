BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS supplier_invoice_receipt_matches_id_tenant_uq
 ON procurement.supplier_invoice_receipt_matches(id,tenant_id);
CREATE TABLE finance.supplier_debit_note_claims(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,supplier_invoice_id UUID NOT NULL,
 supplier_return_id UUID NOT NULL,claim_number VARCHAR(100) NOT NULL,claim_date DATE NOT NULL,currency_code CHAR(3) NOT NULL,
 total_minor BIGINT NOT NULL CHECK(total_minor>0),settled_minor BIGINT NOT NULL DEFAULT 0 CHECK(settled_minor>=0 AND settled_minor<=total_minor),
 status VARCHAR(20) NOT NULL CHECK(status IN ('issued','acknowledged','rejected','partially_settled','settled')),
 reason VARCHAR(500) NOT NULL,supplier_response_reference VARCHAR(160),supplier_response_note VARCHAR(500),
 responded_at TIMESTAMPTZ,idempotency_key VARCHAR(120) NOT NULL,request_fingerprint CHAR(64) NOT NULL,
 created_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(supplier_invoice_id,tenant_id) REFERENCES finance.supplier_invoices(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(supplier_return_id,tenant_id) REFERENCES procurement.supplier_returns(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,claim_number),UNIQUE(tenant_id,idempotency_key),UNIQUE(id,tenant_id)
);
CREATE TABLE finance.supplier_debit_note_claim_lines(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,claim_id UUID NOT NULL,
 invoice_line_id UUID NOT NULL,match_id UUID NOT NULL,supplier_return_receipt_line_id UUID NOT NULL,
 claimed_quantity NUMERIC(18,3) NOT NULL CHECK(claimed_quantity>0),
 taxable_minor BIGINT NOT NULL CHECK(taxable_minor>0),tax_minor BIGINT NOT NULL CHECK(tax_minor>=0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(claim_id,tenant_id) REFERENCES finance.supplier_debit_note_claims(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(invoice_line_id,tenant_id) REFERENCES finance.supplier_invoice_lines(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(match_id,tenant_id) REFERENCES procurement.supplier_invoice_receipt_matches(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(supplier_return_receipt_line_id,tenant_id) REFERENCES procurement.supplier_return_receipt_lines(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,claim_id,match_id),UNIQUE(id,tenant_id)
);
CREATE TABLE finance.supplier_debit_note_claim_settlements(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,claim_id UUID NOT NULL,
 supplier_credit_note_id UUID NOT NULL,settled_minor BIGINT NOT NULL CHECK(settled_minor>0),
 idempotency_key VARCHAR(120) NOT NULL,note VARCHAR(500) NOT NULL,
 created_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(claim_id,tenant_id) REFERENCES finance.supplier_debit_note_claims(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(supplier_credit_note_id,tenant_id) REFERENCES finance.supplier_credit_notes(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key),UNIQUE(tenant_id,supplier_credit_note_id),UNIQUE(id,tenant_id)
);
CREATE TABLE finance.supplier_debit_note_claim_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,claim_id UUID NOT NULL,
 event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('issued','acknowledged','rejected','credit_note_settled')),
 note VARCHAR(500) NOT NULL,actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(claim_id,tenant_id) REFERENCES finance.supplier_debit_note_claims(id,tenant_id) ON DELETE RESTRICT
);
CREATE OR REPLACE FUNCTION finance.reject_supplier_debit_claim_evidence_mutation_p335() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'supplier debit note claim evidence is append-only'; END; $$;
CREATE TRIGGER supplier_debit_claim_lines_immutable_p335 BEFORE UPDATE OR DELETE ON finance.supplier_debit_note_claim_lines
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_debit_claim_evidence_mutation_p335();
CREATE TRIGGER supplier_debit_claim_events_immutable_p335 BEFORE UPDATE OR DELETE ON finance.supplier_debit_note_claim_events
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_debit_claim_evidence_mutation_p335();
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['supplier_debit_note_claims','supplier_debit_note_claim_lines','supplier_debit_note_claim_settlements','supplier_debit_note_claim_events'] LOOP
  EXECUTE format('ALTER TABLE finance.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE finance.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON finance.%I USING(tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;
CREATE INDEX supplier_debit_claim_invoice_idx ON finance.supplier_debit_note_claims(tenant_id,supplier_invoice_id,claim_date DESC);
CREATE INDEX supplier_debit_claim_return_line_idx ON finance.supplier_debit_note_claim_lines(tenant_id,supplier_return_receipt_line_id);
COMMIT;

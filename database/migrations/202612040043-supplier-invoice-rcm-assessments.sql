BEGIN;
CREATE TABLE finance.supplier_invoice_rcm_assessments(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,invoice_line_id UUID NOT NULL,
 taxable_base_minor NUMERIC(20,0) NOT NULL CHECK(taxable_base_minor>=0),
 cgst_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(cgst_minor>=0),
 sgst_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(sgst_minor>=0),
 igst_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(igst_minor>=0),
 cess_minor NUMERIC(20,0) NOT NULL DEFAULT 0 CHECK(cess_minor>=0),
 total_tax_minor NUMERIC(20,0) NOT NULL CHECK(total_tax_minor>=0),
 itc_treatment VARCHAR(16) NOT NULL CHECK(itc_treatment IN ('eligible','ineligible')),
 calculation_reference VARCHAR(240) NOT NULL CHECK(length(trim(calculation_reference))>=4),
 note VARCHAR(500) NOT NULL CHECK(length(trim(note))>=5),
 assessed_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 assessed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,invoice_line_id),
 FOREIGN KEY(invoice_line_id,tenant_id) REFERENCES finance.supplier_invoice_lines(id,tenant_id) ON DELETE RESTRICT,
 CHECK(total_tax_minor=cgst_minor+sgst_minor+igst_minor+cess_minor)
);
CREATE TABLE finance.supplier_invoice_rcm_assessment_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,assessment_id UUID NOT NULL,
 invoice_line_id UUID NOT NULL,actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('assessment_recorded')),
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(assessment_id) REFERENCES finance.supplier_invoice_rcm_assessments(id) ON DELETE RESTRICT,
 FOREIGN KEY(invoice_line_id,tenant_id) REFERENCES finance.supplier_invoice_lines(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX supplier_invoice_rcm_assessments_tenant_idx ON finance.supplier_invoice_rcm_assessments(tenant_id,assessed_at DESC);
ALTER TABLE finance.supplier_invoice_rcm_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_invoice_rcm_assessments FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_rcm_assessments_tenant ON finance.supplier_invoice_rcm_assessments
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE finance.supplier_invoice_rcm_assessment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_invoice_rcm_assessment_events FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_invoice_rcm_assessment_events_tenant ON finance.supplier_invoice_rcm_assessment_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.reject_supplier_invoice_rcm_assessment_mutation_p454() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SUPPLIER_INVOICE_RCM_ASSESSMENTS_IMMUTABLE'; END $$;
CREATE TRIGGER supplier_invoice_rcm_assessments_immutable BEFORE UPDATE OR DELETE ON finance.supplier_invoice_rcm_assessments
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_invoice_rcm_assessment_mutation_p454();
CREATE FUNCTION finance.reject_supplier_invoice_rcm_assessment_event_mutation_p454() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SUPPLIER_INVOICE_RCM_ASSESSMENT_EVENTS_APPEND_ONLY'; END $$;
CREATE TRIGGER supplier_invoice_rcm_assessment_events_append_only BEFORE UPDATE OR DELETE ON finance.supplier_invoice_rcm_assessment_events
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_invoice_rcm_assessment_event_mutation_p454();
COMMIT;

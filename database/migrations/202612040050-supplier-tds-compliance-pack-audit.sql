BEGIN;
CREATE TABLE finance.supplier_tds_compliance_exports(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,
 from_date DATE NOT NULL,to_date DATE NOT NULL,requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 file_name VARCHAR(180) NOT NULL,row_counts JSONB NOT NULL CHECK(jsonb_typeof(row_counts)='object'),
 content_sha256 CHAR(64) NOT NULL,tds_register_sha256 CHAR(64) NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(to_date>=from_date AND to_date<=from_date+366)
);
CREATE INDEX supplier_tds_compliance_exports_tenant_idx ON finance.supplier_tds_compliance_exports(tenant_id,created_at DESC);
ALTER TABLE finance.supplier_tds_compliance_exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_tds_compliance_exports FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_tds_compliance_exports_tenant ON finance.supplier_tds_compliance_exports
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.reject_supplier_tds_compliance_export_mutation_p462() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SUPPLIER_TDS_COMPLIANCE_EXPORTS_IMMUTABLE'; END $$;
CREATE TRIGGER supplier_tds_compliance_exports_immutable BEFORE UPDATE OR DELETE ON finance.supplier_tds_compliance_exports
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_tds_compliance_export_mutation_p462();
COMMIT;

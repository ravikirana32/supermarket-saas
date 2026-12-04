BEGIN;
CREATE TABLE finance.supplier_tds_register_exports(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 from_date DATE NOT NULL,
 to_date DATE NOT NULL,
 section_code VARCHAR(20),
 supplier_id UUID,
 row_count INTEGER NOT NULL CHECK(row_count BETWEEN 0 AND 50000),
 content_sha256 CHAR(64) NOT NULL,
 file_name VARCHAR(180) NOT NULL,
 filters JSONB NOT NULL CHECK(jsonb_typeof(filters)='object'),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(to_date>=from_date AND to_date<=from_date+366),
 FOREIGN KEY(supplier_id,tenant_id) REFERENCES procurement.suppliers(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX supplier_tds_register_exports_tenant_idx ON finance.supplier_tds_register_exports(tenant_id,created_at DESC);
ALTER TABLE finance.supplier_tds_register_exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.supplier_tds_register_exports FORCE ROW LEVEL SECURITY;
CREATE POLICY supplier_tds_register_exports_tenant_isolation ON finance.supplier_tds_register_exports
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION finance.reject_supplier_tds_register_export_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN RAISE EXCEPTION 'supplier_tds_register_exports_are_append_only'; END $$;
CREATE TRIGGER supplier_tds_register_exports_no_update_delete BEFORE UPDATE OR DELETE ON finance.supplier_tds_register_exports
 FOR EACH ROW EXECUTE FUNCTION finance.reject_supplier_tds_register_export_mutation();
COMMIT;

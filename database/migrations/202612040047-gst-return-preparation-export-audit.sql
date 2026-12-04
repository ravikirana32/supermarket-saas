BEGIN;
CREATE TABLE finance.gst_return_preparation_exports(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,
 from_date DATE NOT NULL,to_date DATE NOT NULL,requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 file_name VARCHAR(180) NOT NULL,row_counts JSONB NOT NULL CHECK(jsonb_typeof(row_counts)='object'),
 content_sha256 CHAR(64) NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(to_date>=from_date AND to_date<=from_date+366)
);
CREATE INDEX gst_return_preparation_exports_tenant_idx ON finance.gst_return_preparation_exports(tenant_id,created_at DESC);
ALTER TABLE finance.gst_return_preparation_exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.gst_return_preparation_exports FORCE ROW LEVEL SECURITY;
CREATE POLICY gst_return_preparation_exports_tenant ON finance.gst_return_preparation_exports
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.reject_gst_return_preparation_export_mutation_p458() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'GST_RETURN_PREPARATION_EXPORTS_IMMUTABLE'; END $$;
CREATE TRIGGER gst_return_preparation_exports_immutable BEFORE UPDATE OR DELETE ON finance.gst_return_preparation_exports
 FOR EACH ROW EXECUTE FUNCTION finance.reject_gst_return_preparation_export_mutation_p458();
COMMIT;

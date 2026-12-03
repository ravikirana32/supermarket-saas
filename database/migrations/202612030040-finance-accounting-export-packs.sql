BEGIN;
CREATE TABLE finance.accounting_export_runs(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 pack_code VARCHAR(40) NOT NULL CHECK(pack_code IN ('trial-balance','journal-register','tally-vouchers','zoho-journals','gst-purchase-register','tds-register','provider-settlements')),
 export_format VARCHAR(8) NOT NULL CHECK(export_format IN ('csv','xml')),from_date DATE NOT NULL,to_date DATE NOT NULL,
 row_count INTEGER NOT NULL CHECK(row_count BETWEEN 0 AND 50000),sha256 CHAR(64) NOT NULL,created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),CHECK(to_date>=from_date),CHECK(to_date-from_date<=366));
CREATE INDEX accounting_export_runs_tenant_date_idx ON finance.accounting_export_runs(tenant_id,created_at DESC);
ALTER TABLE finance.accounting_export_runs ENABLE ROW LEVEL SECURITY;ALTER TABLE finance.accounting_export_runs FORCE ROW LEVEL SECURITY;
CREATE POLICY accounting_export_runs_tenant_isolation ON finance.accounting_export_runs USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION finance.reject_accounting_export_run_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'accounting_export_runs_are_append_only'; END $$;
CREATE TRIGGER accounting_export_runs_no_update_delete BEFORE UPDATE OR DELETE ON finance.accounting_export_runs FOR EACH ROW EXECUTE FUNCTION finance.reject_accounting_export_run_mutation();
COMMIT;

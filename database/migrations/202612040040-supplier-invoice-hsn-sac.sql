BEGIN;
ALTER TABLE finance.supplier_invoice_lines ADD COLUMN hsn_sac_code VARCHAR(8);
ALTER TABLE finance.supplier_invoice_lines ADD CONSTRAINT supplier_invoice_lines_hsn_sac_code_format
 CHECK(hsn_sac_code IS NULL OR hsn_sac_code ~ '^[0-9]{4}([0-9]{2}([0-9]{2})?)?$');
CREATE INDEX supplier_invoice_lines_tenant_hsn_sac_idx
 ON finance.supplier_invoice_lines(tenant_id,hsn_sac_code) WHERE hsn_sac_code IS NOT NULL;
COMMIT;

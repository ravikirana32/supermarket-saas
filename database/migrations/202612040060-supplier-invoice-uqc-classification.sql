BEGIN;
ALTER TABLE finance.supplier_invoice_lines
 ADD COLUMN uqc_code VARCHAR(12) CHECK(uqc_code IS NULL OR uqc_code ~ '^[A-Z0-9]{2,12}$');
CREATE INDEX supplier_invoice_lines_uqc_idx ON finance.supplier_invoice_lines(tenant_id,uqc_code) WHERE uqc_code IS NOT NULL;
COMMIT;

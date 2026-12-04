BEGIN;
ALTER TABLE finance.supplier_invoice_lines
 ADD COLUMN reverse_charge BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX supplier_invoice_lines_tenant_reverse_charge_idx
 ON finance.supplier_invoice_lines(tenant_id,reverse_charge);
COMMIT;

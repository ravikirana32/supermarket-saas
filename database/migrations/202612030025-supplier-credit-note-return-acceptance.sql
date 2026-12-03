BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS supplier_return_receipt_lines_id_tenant_uq
 ON procurement.supplier_return_receipt_lines(id,tenant_id);
ALTER TABLE finance.supplier_credit_note_lines
 ADD COLUMN supplier_return_receipt_line_id UUID;
ALTER TABLE finance.supplier_credit_note_lines
 ADD CONSTRAINT supplier_credit_note_return_receipt_line_fk
 FOREIGN KEY(supplier_return_receipt_line_id,tenant_id)
 REFERENCES procurement.supplier_return_receipt_lines(id,tenant_id) ON DELETE RESTRICT;
CREATE INDEX supplier_credit_note_return_receipt_idx
 ON finance.supplier_credit_note_lines(tenant_id,supplier_return_receipt_line_id);
COMMIT;

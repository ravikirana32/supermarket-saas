BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS supplier_invoice_rcm_assessments_id_tenant_p470_uidx
 ON finance.supplier_invoice_rcm_assessments(id,tenant_id);
ALTER TABLE finance.supplier_invoice_rcm_payment_allocations ADD COLUMN assessment_id UUID;
ALTER TABLE finance.supplier_invoice_rcm_payment_allocations
 ADD CONSTRAINT supplier_invoice_rcm_payment_allocations_assessment_tenant_fk
 FOREIGN KEY(assessment_id,tenant_id) REFERENCES finance.supplier_invoice_rcm_assessments(id,tenant_id) ON DELETE RESTRICT;
DO $$
DECLARE c RECORD;
BEGIN
 FOR c IN SELECT conname FROM pg_constraint
  WHERE conrelid='finance.supplier_invoice_rcm_payment_allocations'::regclass AND contype='u'
 LOOP
  EXECUTE format('ALTER TABLE finance.supplier_invoice_rcm_payment_allocations DROP CONSTRAINT %I',c.conname);
 END LOOP;
END $$;
CREATE UNIQUE INDEX supplier_invoice_rcm_payment_allocations_aggregate_unique
 ON finance.supplier_invoice_rcm_payment_allocations(tenant_id,request_id,liability_account_code) WHERE assessment_id IS NULL;
CREATE UNIQUE INDEX supplier_invoice_rcm_payment_allocations_assessment_unique
 ON finance.supplier_invoice_rcm_payment_allocations(tenant_id,request_id,assessment_id,liability_account_code) WHERE assessment_id IS NOT NULL;
CREATE INDEX supplier_invoice_rcm_payment_allocations_assessment_idx
 ON finance.supplier_invoice_rcm_payment_allocations(tenant_id,assessment_id,liability_account_code);
COMMIT;

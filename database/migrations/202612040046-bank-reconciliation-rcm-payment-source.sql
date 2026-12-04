BEGIN;
ALTER TABLE finance.bank_reconciliation_matches
 DROP CONSTRAINT IF EXISTS bank_reconciliation_matches_source_type_check;
ALTER TABLE finance.bank_reconciliation_matches
 ADD CONSTRAINT bank_reconciliation_matches_source_type_check
 CHECK(source_type IN ('settlement_batch','supplier_payment','supplier_invoice_rcm_payment'));
COMMIT;

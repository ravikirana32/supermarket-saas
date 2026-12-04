BEGIN;
DO $$
DECLARE c RECORD;
BEGIN
 FOR c IN SELECT conname FROM pg_constraint
  WHERE conrelid='finance.bank_reconciliation_matches'::regclass AND contype='c'
   AND pg_get_constraintdef(oid) LIKE '%settlement_batch%'
   AND pg_get_constraintdef(oid) LIKE '%supplier_payment%'
 LOOP
  EXECUTE format('ALTER TABLE finance.bank_reconciliation_matches DROP CONSTRAINT %I',c.conname);
 END LOOP;
END $$;
ALTER TABLE finance.bank_reconciliation_matches
 ADD CONSTRAINT bank_reconciliation_matches_source_type_check
 CHECK(source_type IN ('settlement_batch','supplier_payment','supplier_invoice_rcm_payment','supplier_tds_payment'));
COMMIT;

BEGIN;
DROP INDEX IF EXISTS finance.supplier_payments_tds_rule_idx;
ALTER TABLE finance.supplier_payments DROP CONSTRAINT IF EXISTS supplier_payments_tds_rule_snapshot_ck;
ALTER TABLE finance.supplier_payments DROP CONSTRAINT IF EXISTS supplier_payments_tds_rule_fk;
ALTER TABLE finance.supplier_payments DROP COLUMN IF EXISTS tds_rule_snapshot;
ALTER TABLE finance.supplier_payments DROP COLUMN IF EXISTS tds_rule_id;
COMMIT;

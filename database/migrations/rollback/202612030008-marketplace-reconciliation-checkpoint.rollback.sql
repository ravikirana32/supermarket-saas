BEGIN;
DROP INDEX IF EXISTS marketplace.marketplace_parent_payment_reconciliation_due_idx;
ALTER TABLE marketplace.parent_payment_attempts DROP COLUMN IF EXISTS reconciliation_checked_at;
COMMIT;

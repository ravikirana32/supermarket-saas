BEGIN;
DROP INDEX IF EXISTS commerce.order_dispute_evidence_reconciliation_due_idx;
ALTER TABLE commerce.order_dispute_evidence_submissions
 DROP COLUMN IF EXISTS last_reconcile_error,
 DROP COLUMN IF EXISTS last_reconciled_at,
 DROP COLUMN IF EXISTS next_reconcile_at,
 DROP COLUMN IF EXISTS reconcile_attempts,
 DROP COLUMN IF EXISTS reconciliation_lease_expires_at,
 DROP COLUMN IF EXISTS reconciliation_lease_token;
COMMIT;

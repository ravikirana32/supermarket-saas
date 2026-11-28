BEGIN;
ALTER TABLE billing.pending_payment_recovery_cases
  ADD COLUMN IF NOT EXISTS alert_queued_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS pending_payment_recovery_alert_pending_idx
  ON billing.pending_payment_recovery_cases(tenant_id,created_at,id)
  WHERE status='open' AND alert_queued_at IS NULL;
COMMIT;

BEGIN;
ALTER TABLE billing.refund_disputes
 ADD COLUMN IF NOT EXISTS last_provider_poll_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS refund_disputes_provider_poll_cursor_idx
 ON billing.refund_disputes(tenant_id,last_provider_poll_at,id)
 WHERE status IN ('open','evidence_submitted');
COMMIT;

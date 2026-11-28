BEGIN;
ALTER TABLE billing.refund_intents
 ADD COLUMN failure_reason VARCHAR(500),
 ADD COLUMN failed_at TIMESTAMPTZ;
CREATE INDEX billing_refund_failed_recovery_idx
 ON billing.refund_intents(tenant_id,created_at) WHERE status='failed';
COMMENT ON COLUMN billing.refund_intents.failure_reason IS 'Sanitized provider/operator failure reason; failed intents remain immutable evidence and are retried by creating a new idempotent intent.';
COMMENT ON COLUMN billing.refund_intents.failed_at IS 'Timestamp at which provider failure was confirmed.';
COMMIT;

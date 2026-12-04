BEGIN;
ALTER TABLE finance.chargeback_posting_outbox DROP CONSTRAINT chargeback_posting_outbox_status_check;
ALTER TABLE finance.chargeback_posting_outbox ADD CONSTRAINT chargeback_posting_outbox_status_check CHECK(status IN ('pending','processing','posted','dead_lettered'));
ALTER TABLE finance.chargeback_posting_outbox
 ADD COLUMN lease_token UUID,
 ADD COLUMN lease_expires_at TIMESTAMPTZ;
CREATE INDEX chargeback_posting_outbox_worker_claim_idx
 ON finance.chargeback_posting_outbox(tenant_id,status,next_attempt_at,lease_expires_at,created_at,id)
 WHERE status IN ('pending','processing');
COMMIT;
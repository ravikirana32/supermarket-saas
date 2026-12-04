BEGIN;
UPDATE finance.chargeback_posting_outbox SET status='pending',lease_token=NULL,lease_expires_at=NULL WHERE status='processing';
DROP INDEX finance.chargeback_posting_outbox_worker_claim_idx;
ALTER TABLE finance.chargeback_posting_outbox DROP COLUMN lease_expires_at,DROP COLUMN lease_token;
ALTER TABLE finance.chargeback_posting_outbox DROP CONSTRAINT chargeback_posting_outbox_status_check;
ALTER TABLE finance.chargeback_posting_outbox ADD CONSTRAINT chargeback_posting_outbox_status_check CHECK(status IN ('pending','posted','dead_lettered'));
COMMIT;
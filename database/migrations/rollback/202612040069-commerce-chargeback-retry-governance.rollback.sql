BEGIN;
DROP INDEX finance.chargeback_posting_outbox_retry_due_idx;
ALTER TABLE finance.chargeback_posting_outbox DROP COLUMN retry_policy_version,DROP COLUMN dead_lettered_at,DROP COLUMN last_attempt_at,DROP COLUMN next_attempt_at;
UPDATE finance.chargeback_posting_outbox SET status='pending' WHERE status='dead_lettered';
ALTER TABLE finance.chargeback_posting_outbox DROP CONSTRAINT chargeback_posting_outbox_status_check;
ALTER TABLE finance.chargeback_posting_outbox ADD CONSTRAINT chargeback_posting_outbox_status_check CHECK(status IN ('pending','posted'));
COMMIT;
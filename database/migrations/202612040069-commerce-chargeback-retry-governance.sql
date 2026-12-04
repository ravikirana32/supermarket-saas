BEGIN;
ALTER TABLE finance.chargeback_posting_outbox DROP CONSTRAINT chargeback_posting_outbox_status_check;
ALTER TABLE finance.chargeback_posting_outbox ADD CONSTRAINT chargeback_posting_outbox_status_check CHECK(status IN ('pending','posted','dead_lettered'));
ALTER TABLE finance.chargeback_posting_outbox ADD COLUMN next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE finance.chargeback_posting_outbox ADD COLUMN last_attempt_at TIMESTAMPTZ;
ALTER TABLE finance.chargeback_posting_outbox ADD COLUMN dead_lettered_at TIMESTAMPTZ;
ALTER TABLE finance.chargeback_posting_outbox ADD COLUMN retry_policy_version VARCHAR(24) NOT NULL DEFAULT 'exp-backoff-v1';
CREATE INDEX chargeback_posting_outbox_retry_due_idx ON finance.chargeback_posting_outbox(tenant_id,next_attempt_at,created_at,id) WHERE status='pending';
COMMIT;
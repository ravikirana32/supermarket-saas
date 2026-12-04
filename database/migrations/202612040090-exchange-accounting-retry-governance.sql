BEGIN;
ALTER TABLE finance.exchange_accounting_orchestrations DROP CONSTRAINT exchange_accounting_orchestrations_status_check;
ALTER TABLE finance.exchange_accounting_orchestrations ADD CONSTRAINT exchange_accounting_orchestrations_status_check
 CHECK(status IN ('processing','cogs_posted','failed','dead_lettered','completed'));
ALTER TABLE finance.exchange_accounting_orchestrations ADD COLUMN next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE finance.exchange_accounting_orchestrations ADD COLUMN dead_lettered_at TIMESTAMPTZ;
CREATE INDEX exchange_accounting_orchestration_due_idx ON finance.exchange_accounting_orchestrations(tenant_id,next_attempt_at,updated_at)
 WHERE status IN ('failed','cogs_posted');
COMMIT;
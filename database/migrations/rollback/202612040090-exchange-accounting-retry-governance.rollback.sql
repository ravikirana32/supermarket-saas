BEGIN;
DROP INDEX IF EXISTS finance.exchange_accounting_orchestration_due_idx;
ALTER TABLE finance.exchange_accounting_orchestrations DROP COLUMN dead_lettered_at,DROP COLUMN next_attempt_at;
UPDATE finance.exchange_accounting_orchestrations SET status='failed' WHERE status='dead_lettered';
ALTER TABLE finance.exchange_accounting_orchestrations DROP CONSTRAINT exchange_accounting_orchestrations_status_check;
ALTER TABLE finance.exchange_accounting_orchestrations ADD CONSTRAINT exchange_accounting_orchestrations_status_check
 CHECK(status IN ('processing','cogs_posted','failed','completed'));
COMMIT;
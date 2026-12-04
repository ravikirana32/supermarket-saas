BEGIN;
DROP TABLE IF EXISTS finance.fiscal_period_reopen_events;
DROP TABLE IF EXISTS finance.fiscal_period_reopen_requests;
DROP FUNCTION IF EXISTS finance.reject_fiscal_period_reopen_event_mutation();
COMMIT;

BEGIN;
DROP TABLE IF EXISTS finance.chargeback_posting_retry_events;
DROP FUNCTION IF EXISTS finance.reject_chargeback_posting_retry_event_mutation();
COMMIT;

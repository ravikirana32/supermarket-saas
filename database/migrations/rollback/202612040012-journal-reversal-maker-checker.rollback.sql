BEGIN;
DROP TRIGGER IF EXISTS journal_reversal_request_events_append_only ON finance.journal_reversal_request_events;
DROP FUNCTION IF EXISTS finance.reject_journal_reversal_event_mutation_p390();
DROP TRIGGER IF EXISTS journal_reversal_request_transition_guard ON finance.journal_reversal_requests;
DROP FUNCTION IF EXISTS finance.guard_journal_reversal_request_transition_p390();
DROP TABLE IF EXISTS finance.journal_reversal_request_events;
DROP TABLE IF EXISTS finance.journal_reversal_requests;
COMMIT;

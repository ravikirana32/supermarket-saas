BEGIN;
DROP TABLE IF EXISTS finance.posting_outbox_attempts;
DROP TABLE IF EXISTS finance.posting_outbox;
DROP FUNCTION IF EXISTS finance.reject_posting_outbox_attempt_mutation();
DROP FUNCTION IF EXISTS finance.reject_posting_outbox_delete();
DROP FUNCTION IF EXISTS finance.guard_posting_outbox_identity();
COMMIT;

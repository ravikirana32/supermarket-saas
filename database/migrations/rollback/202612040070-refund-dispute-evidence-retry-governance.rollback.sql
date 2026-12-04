BEGIN;
DROP INDEX IF EXISTS billing.refund_dispute_evidence_submissions_retry_due_idx;
UPDATE billing.refund_dispute_evidence_submissions SET status='failed' WHERE status='dead_lettered';
ALTER TABLE billing.refund_dispute_evidence_submissions
  DROP COLUMN IF EXISTS dead_lettered_at,
  DROP COLUMN IF EXISTS last_attempt_at,
  DROP COLUMN IF EXISTS next_attempt_at;
ALTER TABLE billing.refund_dispute_evidence_submissions
  DROP CONSTRAINT IF EXISTS refund_dispute_evidence_submissions_status_check;
ALTER TABLE billing.refund_dispute_evidence_submissions
  ADD CONSTRAINT refund_dispute_evidence_submissions_status_check
  CHECK(status IN ('submitting','submitted','failed','outcome_unknown','provider_processing'));
COMMIT;
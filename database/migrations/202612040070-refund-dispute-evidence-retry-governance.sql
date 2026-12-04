BEGIN;
ALTER TABLE billing.refund_dispute_evidence_submissions
  DROP CONSTRAINT IF EXISTS refund_dispute_evidence_submissions_status_check;
ALTER TABLE billing.refund_dispute_evidence_submissions
  ADD CONSTRAINT refund_dispute_evidence_submissions_status_check
  CHECK(status IN ('submitting','submitted','failed','outcome_unknown','provider_processing','dead_lettered'));
ALTER TABLE billing.refund_dispute_evidence_submissions
  ADD COLUMN next_attempt_at TIMESTAMPTZ,
  ADD COLUMN last_attempt_at TIMESTAMPTZ,
  ADD COLUMN dead_lettered_at TIMESTAMPTZ;
UPDATE billing.refund_dispute_evidence_submissions
SET last_attempt_at=updated_at
WHERE last_attempt_at IS NULL;
CREATE INDEX refund_dispute_evidence_submissions_retry_due_idx
 ON billing.refund_dispute_evidence_submissions(tenant_id,next_attempt_at,updated_at,id)
 WHERE status='failed';
COMMIT;
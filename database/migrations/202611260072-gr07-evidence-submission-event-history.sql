BEGIN;

ALTER TABLE billing.refund_dispute_evidence_submission_events
  DROP CONSTRAINT IF EXISTS refund_dispute_evidence_submission_events_event_type_check;
ALTER TABLE billing.refund_dispute_evidence_submission_events
  ADD CONSTRAINT refund_dispute_evidence_submission_events_event_type_check
  CHECK(event_type IN (
    'submission_started','submission_retry_started','pre_dispatch_failed',
    'provider_accepted','failed','outcome_unknown','provider_status_accepted',
    'provider_status_rejected','provider_status_pending','provider_status_not_found',
    'reconciliation_started','reconciliation_failed'
  ));

CREATE INDEX IF NOT EXISTS refund_dispute_evidence_submission_events_history_idx
  ON billing.refund_dispute_evidence_submission_events(tenant_id,submission_id,occurred_at DESC,id DESC);

COMMIT;

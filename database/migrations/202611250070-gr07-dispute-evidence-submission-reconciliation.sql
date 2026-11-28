BEGIN;
ALTER TABLE billing.refund_dispute_evidence_submissions
  DROP CONSTRAINT IF EXISTS refund_dispute_evidence_submissions_status_check;
ALTER TABLE billing.refund_dispute_evidence_submissions
  ADD CONSTRAINT refund_dispute_evidence_submissions_status_check
  CHECK(status IN ('submitting','submitted','failed','outcome_unknown','provider_processing'));

ALTER TABLE billing.refund_dispute_evidence_submission_events
  DROP CONSTRAINT IF EXISTS refund_dispute_evidence_submission_events_event_type_check;
ALTER TABLE billing.refund_dispute_evidence_submission_events
  ADD CONSTRAINT refund_dispute_evidence_submission_events_event_type_check
  CHECK(event_type IN ('submission_started','provider_accepted','failed','outcome_unknown',
    'provider_status_accepted','provider_status_rejected','provider_status_pending','provider_status_not_found'));

CREATE INDEX refund_dispute_evidence_submissions_reconcile_idx
 ON billing.refund_dispute_evidence_submissions(tenant_id,status,updated_at)
 WHERE status IN ('submitting','outcome_unknown','provider_processing');

INSERT INTO identity.permissions(code,description)
VALUES ('billing.refund.dispute.evidence.submission.reconcile',
 'Reconcile an ambiguous provider dispute evidence submission against provider status')
ON CONFLICT(code) DO NOTHING;
INSERT INTO identity.role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM identity.roles r CROSS JOIN identity.permissions p
WHERE r.code='tenant-owner' AND p.code='billing.refund.dispute.evidence.submission.reconcile'
ON CONFLICT(role_id,permission_id) DO NOTHING;
COMMIT;

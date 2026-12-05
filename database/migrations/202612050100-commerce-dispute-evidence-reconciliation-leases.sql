BEGIN;
ALTER TABLE commerce.order_dispute_evidence_submissions
 ADD COLUMN reconciliation_lease_token UUID,
 ADD COLUMN reconciliation_lease_expires_at TIMESTAMPTZ,
 ADD COLUMN reconcile_attempts INTEGER NOT NULL DEFAULT 0 CHECK(reconcile_attempts BETWEEN 0 AND 10),
 ADD COLUMN next_reconcile_at TIMESTAMPTZ,
 ADD COLUMN last_reconciled_at TIMESTAMPTZ,
 ADD COLUMN last_reconcile_error VARCHAR(240);
UPDATE commerce.order_dispute_evidence_submissions SET next_reconcile_at=now()
 WHERE status IN ('pending','unknown') AND provider_submission_id IS NOT NULL;
CREATE INDEX order_dispute_evidence_reconciliation_due_idx
 ON commerce.order_dispute_evidence_submissions(tenant_id,status,next_reconcile_at,reconciliation_lease_expires_at,created_at,id)
 WHERE status IN ('pending','unknown') AND provider_submission_id IS NOT NULL;
COMMIT;

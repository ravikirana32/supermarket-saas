BEGIN;
ALTER TABLE billing.payment_reconciliation_case_events
 ADD COLUMN evidence_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE billing.payment_reconciliation_case_events
 ADD CONSTRAINT payment_reconciliation_evidence_snapshot_object
 CHECK(jsonb_typeof(evidence_snapshot)='object');
COMMENT ON COLUMN billing.payment_reconciliation_case_events.evidence_snapshot IS
 'Sanitized, immutable snapshot of server-validated payment and recovery evidence at operator decision time; excludes raw provider payloads and credentials.';
COMMIT;

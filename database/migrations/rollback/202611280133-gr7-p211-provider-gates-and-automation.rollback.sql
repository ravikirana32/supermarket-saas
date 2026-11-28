BEGIN;
DROP INDEX IF EXISTS identity.evidence_audit_p210_escalation_retry_idx;
ALTER TABLE identity.evidence_audit_p210_escalation_outbox DROP COLUMN IF EXISTS lease_expires_at;
ALTER TABLE identity.evidence_audit_p210_escalation_outbox DROP COLUMN IF EXISTS lease_owner;
ALTER TABLE identity.evidence_audit_p210_escalation_outbox DROP COLUMN IF EXISTS next_attempt_at;
COMMIT;

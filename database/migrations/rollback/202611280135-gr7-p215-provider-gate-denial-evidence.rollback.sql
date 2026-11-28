BEGIN;
DROP TABLE IF EXISTS identity.evidence_audit_p215_provider_gate_denials;
DROP FUNCTION IF EXISTS identity.reject_p215_provider_gate_denial_mutation();
COMMIT;

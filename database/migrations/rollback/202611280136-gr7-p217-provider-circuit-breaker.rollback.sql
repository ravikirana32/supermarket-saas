BEGIN;
DROP TABLE IF EXISTS identity.evidence_audit_p217_provider_circuit_events;
DROP TABLE IF EXISTS identity.evidence_audit_p217_provider_circuit_state;
DROP FUNCTION IF EXISTS identity.reject_p217_provider_circuit_event_mutation();
COMMIT;

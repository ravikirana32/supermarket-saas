BEGIN;
DROP TABLE IF EXISTS identity.evidence_audit_p212_provider_operation_events;
DROP FUNCTION IF EXISTS identity.reject_p212_provider_operation_event_mutation();
DELETE FROM identity.permissions WHERE code='platform.evidence_audit.provider.operation_history.read';
COMMIT;

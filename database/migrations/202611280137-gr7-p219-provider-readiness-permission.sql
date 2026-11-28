BEGIN;
INSERT INTO identity.permissions(code,description) VALUES('platform.evidence_audit.provider.readiness.read','Read provider operational readiness, certification, circuit, worker and incident evidence.') ON CONFLICT(code) DO NOTHING;
COMMIT;

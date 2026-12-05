BEGIN;
CREATE TABLE commerce.commerce_worker_recovery_verifications (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 incident_id UUID NOT NULL,
 outcome VARCHAR(16) NOT NULL CHECK(outcome IN ('passed','failed')),
 evidence_reference VARCHAR(500) NOT NULL,
 notes VARCHAR(1000) NOT NULL,
 verified_by VARCHAR(160) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX commerce_worker_recovery_verifications_incident_idx
 ON commerce.commerce_worker_recovery_verifications(incident_id,created_at DESC);
COMMIT;
-- Rollback:
-- BEGIN;
-- DROP TABLE IF EXISTS commerce.commerce_worker_recovery_verifications;
-- COMMIT;

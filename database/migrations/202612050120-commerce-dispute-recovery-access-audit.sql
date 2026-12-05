BEGIN;
CREATE TABLE commerce.commerce_worker_recovery_access_audit (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_user_id VARCHAR(160) NOT NULL,
 action VARCHAR(80) NOT NULL,
 metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX commerce_worker_recovery_access_audit_actor_idx
 ON commerce.commerce_worker_recovery_access_audit(actor_user_id,created_at DESC);
CREATE INDEX commerce_worker_recovery_access_audit_action_idx
 ON commerce.commerce_worker_recovery_access_audit(action,created_at DESC);
REVOKE UPDATE,DELETE,TRUNCATE ON commerce.commerce_worker_recovery_access_audit FROM PUBLIC;
COMMIT;
-- Rollback:
-- BEGIN;
-- DROP TABLE IF EXISTS commerce.commerce_worker_recovery_access_audit;
-- COMMIT;

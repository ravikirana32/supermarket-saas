BEGIN;
CREATE INDEX commerce_worker_recovery_access_audit_created_idx
 ON commerce.commerce_worker_recovery_access_audit(created_at DESC,id DESC);
COMMIT;
-- Rollback:
-- BEGIN;
-- DROP INDEX IF EXISTS commerce.commerce_worker_recovery_access_audit_created_idx;
-- COMMIT;

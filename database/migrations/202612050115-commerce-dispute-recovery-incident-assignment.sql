BEGIN;
ALTER TABLE commerce.commerce_worker_failure_incidents
 ADD COLUMN assigned_to UUID,
 ADD COLUMN assigned_at TIMESTAMPTZ,
 ADD COLUMN assigned_by VARCHAR(160),
 ADD COLUMN assignment_note VARCHAR(500),
 ADD CONSTRAINT commerce_worker_failure_incidents_assignment_pair_check CHECK ((assigned_to IS NULL)=(assigned_at IS NULL)),
 ADD CONSTRAINT commerce_worker_failure_incidents_assignment_actor_check CHECK ((assigned_to IS NULL)=(assigned_by IS NOT NULL AND assignment_note IS NOT NULL));
CREATE INDEX commerce_worker_failure_incidents_assignee_idx ON commerce.commerce_worker_failure_incidents(assigned_to,status,last_seen_at DESC) WHERE assigned_to IS NOT NULL AND status IN ('open','acknowledged');
COMMIT;
-- Rollback:
-- BEGIN;
-- DROP INDEX IF EXISTS commerce.commerce_worker_failure_incidents_assignee_idx;
-- ALTER TABLE commerce.commerce_worker_failure_incidents DROP CONSTRAINT IF EXISTS commerce_worker_failure_incidents_assignment_actor_check, DROP CONSTRAINT IF EXISTS commerce_worker_failure_incidents_assignment_pair_check, DROP COLUMN IF EXISTS assignment_note, DROP COLUMN IF EXISTS assigned_by, DROP COLUMN IF EXISTS assigned_at, DROP COLUMN IF EXISTS assigned_to;
-- COMMIT;

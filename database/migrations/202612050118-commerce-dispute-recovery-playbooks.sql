BEGIN;
CREATE TABLE commerce.commerce_worker_recovery_playbooks (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 failure_code VARCHAR(120) NOT NULL UNIQUE,
 title VARCHAR(180) NOT NULL,
 diagnosis TEXT NOT NULL,
 safe_steps JSONB NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(safe_steps)='array'),
 escalation_condition TEXT NOT NULL,
 owner_role VARCHAR(80) NOT NULL,
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
 enabled BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO commerce.commerce_worker_recovery_playbooks(failure_code,title,diagnosis,safe_steps,escalation_condition,owner_role) VALUES
('COMMERCE_DISPUTE_EVIDENCE_RECOVERY_CHECKPOINT_MISSING','Recovery checkpoint missing','The recovery worker checkpoint row is unavailable; cursor continuity cannot be guaranteed.', '["Inspect the worker checkpoint migration state.","Confirm the checkpoint row exists for the configured worker key.","Restore the checkpoint from the approved recovery procedure before restarting the worker."]'::jsonb,'Escalate immediately if the checkpoint cannot be restored without losing recovery cursor integrity.','Platform Operations'),
('COMMERCE_DISPUTE_EVIDENCE_RECOVERY_CHECKPOINT_UPDATE_FAILED','Checkpoint update rejected','The worker could not persist its cursor under the active lease fence.', '["Inspect lease owner, generation and expiry.","Check database availability and write permissions.","Do not manually advance the cursor; allow the worker to reacquire a valid lease."]'::jsonb,'Escalate if repeated fenced updates fail or cursor progress remains stalled.','Platform Operations'),
('COMMERCE_DISPUTE_EVIDENCE_RECOVERY_LEASE_ACQUIRE_FAILED','Recovery lease acquisition failed','The worker could not acquire a valid checkpoint lease.', '["Check for another active worker instance.","Inspect lease expiry and database clock health.","Verify worker identity and lease configuration before retrying."]'::jsonb,'Escalate if no valid owner is active and lease acquisition continues to fail.','Platform Operations'),
('COMMERCE_DISPUTE_EVIDENCE_RECOVERY_LEASE_LOST','Recovery lease lost','The worker lost its fenced lease and must stop checkpoint mutations.', '["Confirm the previous worker stopped processing.","Inspect lease generation and competing worker instances.","Restart only after a new lease has been acquired."]'::jsonb,'Escalate if multiple workers repeatedly contend or lease fencing cannot be established.','Platform Security')
ON CONFLICT(failure_code) DO UPDATE SET title=EXCLUDED.title,diagnosis=EXCLUDED.diagnosis,safe_steps=EXCLUDED.safe_steps,escalation_condition=EXCLUDED.escalation_condition,owner_role=EXCLUDED.owner_role,version=commerce.commerce_worker_recovery_playbooks.version+1,updated_at=now();
COMMIT;
-- Rollback:
-- BEGIN;
-- DROP TABLE IF EXISTS commerce.commerce_worker_recovery_playbooks;
-- COMMIT;

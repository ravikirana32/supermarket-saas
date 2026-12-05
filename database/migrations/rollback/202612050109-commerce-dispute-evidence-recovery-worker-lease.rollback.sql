BEGIN;
DROP INDEX IF EXISTS commerce.commerce_worker_checkpoints_lease_expiry_idx;
ALTER TABLE commerce.commerce_worker_checkpoints
  DROP CONSTRAINT IF EXISTS commerce_worker_checkpoints_lease_pair_check,
  DROP COLUMN IF EXISTS lease_expires_at,
  DROP COLUMN IF EXISTS lease_owner;
COMMIT;

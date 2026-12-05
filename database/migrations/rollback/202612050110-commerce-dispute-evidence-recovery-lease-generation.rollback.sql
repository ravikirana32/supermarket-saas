BEGIN;
ALTER TABLE commerce.commerce_worker_checkpoints
  DROP COLUMN IF EXISTS lease_generation;
COMMIT;

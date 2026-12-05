BEGIN;
ALTER TABLE commerce.commerce_worker_checkpoints
  ADD COLUMN lease_generation BIGINT NOT NULL DEFAULT 0
    CHECK (lease_generation >= 0);
COMMIT;

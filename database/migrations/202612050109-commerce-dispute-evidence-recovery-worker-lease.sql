BEGIN;
ALTER TABLE commerce.commerce_worker_checkpoints
  ADD COLUMN lease_owner VARCHAR(160),
  ADD COLUMN lease_expires_at TIMESTAMPTZ,
  ADD CONSTRAINT commerce_worker_checkpoints_lease_pair_check
    CHECK ((lease_owner IS NULL AND lease_expires_at IS NULL)
        OR (lease_owner IS NOT NULL AND lease_expires_at IS NOT NULL));
CREATE INDEX commerce_worker_checkpoints_lease_expiry_idx
  ON commerce.commerce_worker_checkpoints(lease_expires_at);
COMMIT;

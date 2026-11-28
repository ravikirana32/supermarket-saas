BEGIN;
ALTER TABLE identity.notification_outbox
  ADD COLUMN IF NOT EXISTS max_attempts INTEGER NOT NULL DEFAULT 8 CHECK (max_attempts BETWEEN 1 AND 20),
  ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(160);
CREATE UNIQUE INDEX IF NOT EXISTS notification_outbox_idempotency_uq
  ON identity.notification_outbox(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS notification_outbox_claim_idx
  ON identity.notification_outbox(available_at,created_at)
  WHERE status IN ('pending','failed','processing');
COMMIT;

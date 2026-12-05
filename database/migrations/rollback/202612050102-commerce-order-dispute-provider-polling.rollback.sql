BEGIN;
DROP INDEX IF EXISTS commerce.order_disputes_provider_poll_due_idx;
ALTER TABLE commerce.order_disputes DROP COLUMN IF EXISTS provider_poll_lease_expires_at,DROP COLUMN IF EXISTS provider_poll_lease_token,DROP COLUMN IF EXISTS provider_poll_error,DROP COLUMN IF EXISTS next_provider_poll_at,DROP COLUMN IF EXISTS last_provider_poll_at,DROP COLUMN IF EXISTS provider_poll_attempts;
COMMIT;

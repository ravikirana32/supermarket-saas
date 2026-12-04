BEGIN;
DROP INDEX IF EXISTS marketplace.parent_payment_attempt_provider_lookup_miss_idx;
ALTER TABLE marketplace.parent_payment_attempts
 DROP COLUMN IF EXISTS recovery_reservations_released_at,
 DROP COLUMN IF EXISTS last_provider_lookup_miss_at,
 DROP COLUMN IF EXISTS provider_lookup_miss_count;
COMMIT;

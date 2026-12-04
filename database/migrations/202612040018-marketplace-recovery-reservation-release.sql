BEGIN;
ALTER TABLE marketplace.parent_payment_attempts
 ADD COLUMN provider_lookup_miss_count INTEGER NOT NULL DEFAULT 0 CHECK(provider_lookup_miss_count>=0),
 ADD COLUMN last_provider_lookup_miss_at TIMESTAMPTZ,
 ADD COLUMN recovery_reservations_released_at TIMESTAMPTZ;
CREATE INDEX parent_payment_attempt_provider_lookup_miss_idx
 ON marketplace.parent_payment_attempts(status,created_at,last_provider_lookup_miss_at)
 WHERE status IN ('creating','outcome_unknown') AND provider_order_id IS NULL;
COMMIT;

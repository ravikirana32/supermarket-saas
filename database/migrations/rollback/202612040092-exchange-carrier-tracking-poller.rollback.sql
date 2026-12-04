BEGIN;
DROP INDEX IF EXISTS delivery.carrier_exchange_tracking_due_idx;
ALTER TABLE delivery.carrier_shipments DROP COLUMN tracking_poll_disabled_at,DROP COLUMN last_tracking_error,DROP COLUMN tracking_poll_failures,DROP COLUMN tracking_poll_attempts,DROP COLUMN next_tracking_poll_at,DROP COLUMN last_tracking_poll_at;
COMMIT;
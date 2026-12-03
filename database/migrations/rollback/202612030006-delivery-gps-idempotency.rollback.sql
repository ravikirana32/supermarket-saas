BEGIN;
DROP INDEX IF EXISTS delivery.delivery_location_client_event_unique;
ALTER TABLE delivery.delivery_location_events DROP COLUMN IF EXISTS client_event_key;
COMMIT;

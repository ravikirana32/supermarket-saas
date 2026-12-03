BEGIN;
DROP TRIGGER IF EXISTS external_carrier_events_no_update_delete ON delivery.external_carrier_events;
DROP FUNCTION IF EXISTS delivery.reject_external_carrier_event_mutation();
DROP TABLE IF EXISTS delivery.external_carrier_events;
DROP INDEX IF EXISTS delivery.deliveries_external_carrier_run_idx;
ALTER TABLE delivery.deliveries DROP COLUMN IF EXISTS external_carrier_updated_at,DROP COLUMN IF EXISTS external_carrier_tracking_code,DROP COLUMN IF EXISTS external_carrier_status,DROP COLUMN IF EXISTS external_carrier_run_id;
ALTER TABLE marketplace.parent_order_delivery_legs DROP COLUMN IF EXISTS carrier_occurred_at;
COMMIT;

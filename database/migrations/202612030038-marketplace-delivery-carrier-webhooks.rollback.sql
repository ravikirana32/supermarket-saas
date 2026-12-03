BEGIN;
DROP TRIGGER IF EXISTS parent_delivery_carrier_events_no_update_delete ON marketplace.parent_order_delivery_carrier_events;
DROP FUNCTION IF EXISTS marketplace.reject_parent_delivery_carrier_event_mutation();
DROP TABLE IF EXISTS marketplace.parent_order_delivery_carrier_events;
ALTER TABLE marketplace.parent_order_delivery_legs DROP COLUMN IF EXISTS updated_at,DROP COLUMN IF EXISTS carrier_status,DROP COLUMN IF EXISTS leg_status;
COMMIT;

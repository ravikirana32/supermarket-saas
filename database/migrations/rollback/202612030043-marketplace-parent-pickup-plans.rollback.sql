BEGIN;
DROP TRIGGER IF EXISTS parent_order_pickup_events_no_update_delete ON marketplace.parent_order_pickup_run_events;
DROP FUNCTION IF EXISTS marketplace.reject_parent_order_pickup_event_mutation();
DROP TABLE IF EXISTS marketplace.parent_order_pickup_run_events;
DROP TABLE IF EXISTS marketplace.parent_order_pickup_legs;
DROP TABLE IF EXISTS marketplace.parent_order_pickup_runs;
COMMIT;

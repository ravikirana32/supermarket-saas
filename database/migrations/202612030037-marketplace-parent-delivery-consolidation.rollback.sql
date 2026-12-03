BEGIN;
DROP TRIGGER IF EXISTS parent_delivery_run_events_no_update_delete ON marketplace.parent_order_delivery_run_events;
DROP FUNCTION IF EXISTS marketplace.reject_parent_delivery_run_event_mutation();
DROP TABLE IF EXISTS marketplace.parent_order_delivery_run_events;
DROP TABLE IF EXISTS marketplace.parent_order_delivery_legs;
DROP TABLE IF EXISTS marketplace.parent_order_delivery_runs;
COMMIT;

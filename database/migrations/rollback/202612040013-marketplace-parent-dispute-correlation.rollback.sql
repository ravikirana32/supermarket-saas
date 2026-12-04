BEGIN;
DROP TRIGGER IF EXISTS parent_order_dispute_events_append_only ON marketplace.parent_order_dispute_events;
DROP FUNCTION IF EXISTS marketplace.reject_parent_order_dispute_event_mutation_p392();
DROP TABLE IF EXISTS marketplace.parent_order_dispute_events;
DROP TABLE IF EXISTS marketplace.parent_order_disputes;
COMMIT;

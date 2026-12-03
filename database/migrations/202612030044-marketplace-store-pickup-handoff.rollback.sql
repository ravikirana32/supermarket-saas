BEGIN;
DROP TRIGGER IF EXISTS marketplace_pickup_leg_events_no_update_delete ON commerce.marketplace_pickup_leg_events;
DROP FUNCTION IF EXISTS commerce.reject_marketplace_pickup_event_mutation();
DROP TABLE IF EXISTS commerce.marketplace_pickup_leg_events;
DROP TABLE IF EXISTS commerce.marketplace_pickup_legs;
COMMIT;

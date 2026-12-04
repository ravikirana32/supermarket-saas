BEGIN;
ALTER TABLE marketplace.parent_order_delivery_legs DROP COLUMN IF EXISTS estimated_arrival_at,DROP COLUMN IF EXISTS travel_duration_seconds,DROP COLUMN IF EXISTS travel_distance_meters;
ALTER TABLE marketplace.parent_order_delivery_runs DROP COLUMN IF EXISTS route_plan,DROP COLUMN IF EXISTS route_warning;
ALTER TABLE marketplace.parent_order_delivery_runs DROP CONSTRAINT IF EXISTS parent_order_delivery_runs_route_source_check;
ALTER TABLE marketplace.parent_order_delivery_runs ADD CONSTRAINT parent_order_delivery_runs_route_source_check CHECK(route_source IN ('slot_sequence','road_route_preview'));
COMMIT;

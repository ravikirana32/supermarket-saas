BEGIN;
ALTER TABLE marketplace.parent_order_pickup_runs DROP COLUMN IF EXISTS route_plan,DROP COLUMN IF EXISTS route_warning,DROP COLUMN IF EXISTS route_duration_seconds,DROP COLUMN IF EXISTS route_distance_meters,DROP COLUMN IF EXISTS route_source;
COMMIT;

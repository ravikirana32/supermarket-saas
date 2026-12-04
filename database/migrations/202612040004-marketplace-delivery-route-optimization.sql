BEGIN;
ALTER TABLE marketplace.parent_order_delivery_runs DROP CONSTRAINT IF EXISTS parent_order_delivery_runs_route_source_check;
ALTER TABLE marketplace.parent_order_delivery_runs ADD CONSTRAINT parent_order_delivery_runs_route_source_check CHECK(route_source IN ('slot_sequence','road_route_preview','road_route_optimized'));
ALTER TABLE marketplace.parent_order_delivery_runs ADD COLUMN route_warning VARCHAR(500),ADD COLUMN route_plan JSONB NOT NULL DEFAULT '{"origin":"first_pickup_store","legs":[]}'::jsonb CHECK(jsonb_typeof(route_plan)='object');
ALTER TABLE marketplace.parent_order_delivery_legs ADD COLUMN travel_distance_meters INTEGER CHECK(travel_distance_meters IS NULL OR travel_distance_meters>=0),ADD COLUMN travel_duration_seconds INTEGER CHECK(travel_duration_seconds IS NULL OR travel_duration_seconds>=0),ADD COLUMN estimated_arrival_at TIMESTAMPTZ;
COMMIT;

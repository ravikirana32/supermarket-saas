BEGIN;
ALTER TABLE marketplace.parent_order_pickup_runs
 ADD COLUMN route_source VARCHAR(32) NOT NULL DEFAULT 'slot_sequence' CHECK(route_source IN ('slot_sequence','road_route_optimized')),
 ADD COLUMN route_distance_meters INTEGER CHECK(route_distance_meters IS NULL OR route_distance_meters>=0),
 ADD COLUMN route_duration_seconds INTEGER CHECK(route_duration_seconds IS NULL OR route_duration_seconds>=0),
 ADD COLUMN route_warning VARCHAR(500),
 ADD COLUMN route_plan JSONB NOT NULL DEFAULT '{"legs":[]}'::jsonb CHECK(jsonb_typeof(route_plan)='object');
COMMIT;

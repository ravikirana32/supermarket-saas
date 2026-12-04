BEGIN;
ALTER TABLE marketplace.parent_order_delivery_runs ADD COLUMN last_driver_latitude NUMERIC(10,7) CHECK(last_driver_latitude IS NULL OR last_driver_latitude BETWEEN -90 AND 90);
ALTER TABLE marketplace.parent_order_delivery_runs ADD COLUMN last_driver_longitude NUMERIC(10,7) CHECK(last_driver_longitude IS NULL OR last_driver_longitude BETWEEN -180 AND 180);
ALTER TABLE marketplace.parent_order_delivery_runs ADD COLUMN last_driver_location_at TIMESTAMPTZ;
ALTER TABLE marketplace.parent_order_delivery_runs ADD CONSTRAINT parent_delivery_run_driver_location_pair_ck CHECK((last_driver_latitude IS NULL AND last_driver_longitude IS NULL AND last_driver_location_at IS NULL) OR (last_driver_latitude IS NOT NULL AND last_driver_longitude IS NOT NULL AND last_driver_location_at IS NOT NULL));
ALTER TABLE marketplace.parent_order_delivery_runs ADD COLUMN traffic_route_revision INTEGER NOT NULL DEFAULT 0 CHECK(traffic_route_revision>=0);
ALTER TABLE marketplace.parent_order_delivery_runs ADD COLUMN traffic_route_source VARCHAR(48);
ALTER TABLE marketplace.parent_order_delivery_runs ADD COLUMN traffic_route_duration_seconds INTEGER CHECK(traffic_route_duration_seconds IS NULL OR traffic_route_duration_seconds>=0);
ALTER TABLE marketplace.parent_order_delivery_runs ADD COLUMN traffic_route_static_duration_seconds INTEGER CHECK(traffic_route_static_duration_seconds IS NULL OR traffic_route_static_duration_seconds>=0);
ALTER TABLE marketplace.parent_order_delivery_runs ADD COLUMN traffic_route_refreshed_at TIMESTAMPTZ;
ALTER TABLE marketplace.parent_order_delivery_runs ADD COLUMN traffic_route_plan JSONB CHECK(traffic_route_plan IS NULL OR jsonb_typeof(traffic_route_plan)='object');
ALTER TABLE marketplace.parent_order_delivery_runs ADD CONSTRAINT parent_order_delivery_runs_identity_uq UNIQUE(id,parent_order_id,user_id);
ALTER TABLE marketplace.parent_order_delivery_runs DROP CONSTRAINT IF EXISTS parent_order_delivery_runs_route_source_check;
ALTER TABLE marketplace.parent_order_delivery_runs ADD CONSTRAINT parent_order_delivery_runs_route_source_check CHECK(route_source IN ('slot_sequence','road_route_preview','traffic_aware_reoptimized'));
CREATE TABLE marketplace.parent_order_delivery_route_revisions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),run_id UUID NOT NULL,parent_order_id UUID NOT NULL,user_id UUID NOT NULL,revision INTEGER NOT NULL CHECK(revision>0),provider_code VARCHAR(60) NOT NULL,distance_meters INTEGER NOT NULL CHECK(distance_meters>=0),traffic_duration_seconds INTEGER NOT NULL CHECK(traffic_duration_seconds>=0),static_duration_seconds INTEGER NOT NULL CHECK(static_duration_seconds>=0),estimated_delivery_at TIMESTAMPTZ NOT NULL,route_plan JSONB NOT NULL CHECK(jsonb_typeof(route_plan)='object'),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),UNIQUE(run_id,revision),
 FOREIGN KEY(run_id,parent_order_id,user_id) REFERENCES marketplace.parent_order_delivery_runs(id,parent_order_id,user_id) ON DELETE RESTRICT
);
CREATE INDEX parent_delivery_route_revisions_user_idx ON marketplace.parent_order_delivery_route_revisions(user_id,run_id,revision DESC);
ALTER TABLE marketplace.parent_order_delivery_route_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_order_delivery_route_revisions FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_delivery_route_revisions_user_isolation ON marketplace.parent_order_delivery_route_revisions USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid) WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION marketplace.reject_parent_delivery_route_revision_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'parent_delivery_route_revisions_are_append_only'; END $$;
CREATE TRIGGER parent_delivery_route_revisions_no_update_delete BEFORE UPDATE OR DELETE ON marketplace.parent_order_delivery_route_revisions FOR EACH ROW EXECUTE FUNCTION marketplace.reject_parent_delivery_route_revision_mutation();
COMMIT;

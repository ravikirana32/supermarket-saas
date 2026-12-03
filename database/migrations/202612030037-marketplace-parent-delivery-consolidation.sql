BEGIN;
CREATE TABLE marketplace.parent_order_delivery_runs(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),parent_order_id UUID NOT NULL,user_id UUID NOT NULL,status VARCHAR(24) NOT NULL DEFAULT 'ready_for_dispatch'
 CHECK(status IN ('ready_for_dispatch','dispatch_requested','outcome_unknown','dispatched','in_transit','delivered','attention_required','cancelled')),
 idempotency_key VARCHAR(120) NOT NULL,request_fingerprint CHAR(64) NOT NULL,destination_address JSONB NOT NULL CHECK(jsonb_typeof(destination_address)='object'),
 pickup_count INTEGER NOT NULL CHECK(pickup_count BETWEEN 2 AND 10),route_source VARCHAR(32) NOT NULL CHECK(route_source IN ('slot_sequence','road_route_preview')),
 route_distance_meters INTEGER CHECK(route_distance_meters IS NULL OR route_distance_meters>=0),route_duration_seconds INTEGER CHECK(route_duration_seconds IS NULL OR route_duration_seconds>=0),
 estimated_delivery_at TIMESTAMPTZ,provider_code VARCHAR(60),provider_run_id VARCHAR(180),tracking_code VARCHAR(100),last_error VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,UNIQUE(parent_order_id,user_id),UNIQUE(id,parent_order_id,user_id));
CREATE TABLE marketplace.parent_order_delivery_legs(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),run_id UUID NOT NULL,parent_order_id UUID NOT NULL,user_id UUID NOT NULL,tenant_id UUID NOT NULL,store_id UUID NOT NULL,child_order_id UUID NOT NULL,delivery_id UUID NOT NULL,
 sequence_number INTEGER NOT NULL CHECK(sequence_number BETWEEN 1 AND 10),store_name VARCHAR(180) NOT NULL,pickup_address JSONB NOT NULL CHECK(jsonb_typeof(pickup_address)='object'),
 slot_starts_at TIMESTAMPTZ,slot_ends_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(run_id,parent_order_id,user_id) REFERENCES marketplace.parent_order_delivery_runs(id,parent_order_id,user_id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 FOREIGN KEY(child_order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(run_id,sequence_number),UNIQUE(run_id,tenant_id,delivery_id),CHECK(slot_ends_at IS NULL OR slot_starts_at IS NOT NULL AND slot_ends_at>slot_starts_at));
CREATE TABLE marketplace.parent_order_delivery_run_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),run_id UUID NOT NULL,parent_order_id UUID NOT NULL,user_id UUID NOT NULL,event_type VARCHAR(40) NOT NULL,metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(run_id,parent_order_id,user_id) REFERENCES marketplace.parent_order_delivery_runs(id,parent_order_id,user_id) ON DELETE RESTRICT);
CREATE INDEX parent_delivery_run_events_idx ON marketplace.parent_order_delivery_run_events(run_id,occurred_at);
ALTER TABLE marketplace.parent_order_delivery_runs ENABLE ROW LEVEL SECURITY;ALTER TABLE marketplace.parent_order_delivery_runs FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_delivery_runs_user_isolation ON marketplace.parent_order_delivery_runs USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid) WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
ALTER TABLE marketplace.parent_order_delivery_legs ENABLE ROW LEVEL SECURITY;ALTER TABLE marketplace.parent_order_delivery_legs FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_delivery_legs_user_isolation ON marketplace.parent_order_delivery_legs USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid) WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
ALTER TABLE marketplace.parent_order_delivery_run_events ENABLE ROW LEVEL SECURITY;ALTER TABLE marketplace.parent_order_delivery_run_events FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_delivery_run_events_user_isolation ON marketplace.parent_order_delivery_run_events USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid) WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION marketplace.reject_parent_delivery_run_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'parent_delivery_run_events_are_append_only'; END $$;
CREATE TRIGGER parent_delivery_run_events_no_update_delete BEFORE UPDATE OR DELETE ON marketplace.parent_order_delivery_run_events FOR EACH ROW EXECUTE FUNCTION marketplace.reject_parent_delivery_run_event_mutation();
COMMIT;

BEGIN;
ALTER TABLE marketplace.parent_order_delivery_legs ADD COLUMN leg_status VARCHAR(32) NOT NULL DEFAULT 'queued' CHECK(leg_status IN ('queued','picked_up','in_transit','awaiting_recipient_proof','attention_required'));
ALTER TABLE marketplace.parent_order_delivery_legs ADD COLUMN carrier_status VARCHAR(80),ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
CREATE TABLE marketplace.parent_order_delivery_carrier_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),run_id UUID NOT NULL,parent_order_id UUID NOT NULL,user_id UUID NOT NULL,carrier_code VARCHAR(60) NOT NULL,event_id VARCHAR(180) NOT NULL,
 payload_hash CHAR(64) NOT NULL,provider_status VARCHAR(80) NOT NULL,normalized_status VARCHAR(32) NOT NULL,metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(run_id,parent_order_id,user_id) REFERENCES marketplace.parent_order_delivery_runs(id,parent_order_id,user_id) ON DELETE RESTRICT,UNIQUE(carrier_code,event_id));
CREATE INDEX parent_delivery_carrier_events_run_idx ON marketplace.parent_order_delivery_carrier_events(run_id,occurred_at DESC);
ALTER TABLE marketplace.parent_order_delivery_carrier_events ENABLE ROW LEVEL SECURITY;ALTER TABLE marketplace.parent_order_delivery_carrier_events FORCE ROW LEVEL SECURITY;
CREATE POLICY parent_delivery_carrier_events_user_isolation ON marketplace.parent_order_delivery_carrier_events USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid) WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION marketplace.reject_parent_delivery_carrier_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'parent_delivery_carrier_events_are_append_only'; END $$;
CREATE TRIGGER parent_delivery_carrier_events_no_update_delete BEFORE UPDATE OR DELETE ON marketplace.parent_order_delivery_carrier_events FOR EACH ROW EXECUTE FUNCTION marketplace.reject_parent_delivery_carrier_event_mutation();
COMMIT;

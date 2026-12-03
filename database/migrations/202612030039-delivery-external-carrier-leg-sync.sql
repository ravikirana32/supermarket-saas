BEGIN;
ALTER TABLE marketplace.parent_order_delivery_legs ADD COLUMN carrier_occurred_at TIMESTAMPTZ;
ALTER TABLE delivery.deliveries ADD COLUMN external_carrier_run_id UUID,ADD COLUMN external_carrier_status VARCHAR(32) CHECK(external_carrier_status IS NULL OR external_carrier_status IN ('picked_up','in_transit','awaiting_recipient_proof','attention_required')),
 ADD COLUMN external_carrier_tracking_code VARCHAR(100),ADD COLUMN external_carrier_updated_at TIMESTAMPTZ;
CREATE INDEX deliveries_external_carrier_run_idx ON delivery.deliveries(tenant_id,external_carrier_run_id) WHERE external_carrier_run_id IS NOT NULL;
CREATE TABLE delivery.external_carrier_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,delivery_id UUID NOT NULL,run_id UUID NOT NULL,event_id VARCHAR(180) NOT NULL,payload_hash CHAR(64) NOT NULL,
 external_status VARCHAR(32) NOT NULL,metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(metadata)='object'),occurred_at TIMESTAMPTZ NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),FOREIGN KEY(delivery_id,tenant_id) REFERENCES delivery.deliveries(id,tenant_id) ON DELETE RESTRICT,UNIQUE(tenant_id,delivery_id,event_id));
CREATE INDEX external_carrier_events_delivery_idx ON delivery.external_carrier_events(tenant_id,delivery_id,occurred_at DESC);
ALTER TABLE delivery.external_carrier_events ENABLE ROW LEVEL SECURITY;ALTER TABLE delivery.external_carrier_events FORCE ROW LEVEL SECURITY;
CREATE POLICY external_carrier_events_tenant_isolation ON delivery.external_carrier_events USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION delivery.reject_external_carrier_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'external_carrier_events_are_append_only'; END $$;
CREATE TRIGGER external_carrier_events_no_update_delete BEFORE UPDATE OR DELETE ON delivery.external_carrier_events FOR EACH ROW EXECUTE FUNCTION delivery.reject_external_carrier_event_mutation();
COMMIT;

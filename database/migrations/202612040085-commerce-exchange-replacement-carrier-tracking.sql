BEGIN;
ALTER TABLE commerce.order_exchange_replacement_fulfilments DROP CONSTRAINT order_exchange_replacement_fulfilments_status_check;
ALTER TABLE commerce.order_exchange_replacement_fulfilments ADD CONSTRAINT order_exchange_replacement_fulfilments_status_check
 CHECK(status IN ('reserved','dispatching','inventory_issued','shipped','in_transit','awaiting_recipient_proof','delivered','failed','returned','manual_review'));
ALTER TABLE commerce.order_exchange_replacement_fulfilments
 ADD COLUMN carrier_code VARCHAR(40),ADD COLUMN tracking_code VARCHAR(120),ADD COLUMN carrier_status VARCHAR(32),
 ADD COLUMN dispatched_at TIMESTAMPTZ,ADD COLUMN delivered_at TIMESTAMPTZ,ADD COLUMN failure_reason VARCHAR(180),
 ADD CONSTRAINT order_exchange_replacement_fulfilment_tracking_unique UNIQUE(tenant_id,carrier_code,tracking_code);
CREATE TABLE commerce.order_exchange_replacement_fulfilment_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,fulfilment_id UUID NOT NULL,event_type VARCHAR(32) NOT NULL,
 from_status VARCHAR(32),to_status VARCHAR(32),carrier_code VARCHAR(40),tracking_code VARCHAR(120),
 event_id VARCHAR(180),payload_hash CHAR(64),outcome VARCHAR(40),note VARCHAR(500),occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,carrier_code,event_id),
 FOREIGN KEY(fulfilment_id,tenant_id) REFERENCES commerce.order_exchange_replacement_fulfilments(id,tenant_id) ON DELETE RESTRICT
);
ALTER TABLE commerce.order_exchange_replacement_fulfilment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_replacement_fulfilment_events FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_replacement_fulfilment_events_tenant_policy ON commerce.order_exchange_replacement_fulfilment_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION commerce.reject_exchange_fulfilment_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'EXCHANGE_FULFILMENT_EVENT_IMMUTABLE'; END $$;
CREATE TRIGGER order_exchange_replacement_fulfilment_events_immutable BEFORE UPDATE OR DELETE ON commerce.order_exchange_replacement_fulfilment_events
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_exchange_fulfilment_event_mutation();
COMMIT;
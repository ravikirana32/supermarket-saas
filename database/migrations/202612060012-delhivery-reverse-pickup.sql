BEGIN;
CREATE TABLE delivery.carrier_return_shipments(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,
 return_request_id UUID NOT NULL,order_id UUID NOT NULL,carrier_code VARCHAR(60) NOT NULL DEFAULT 'delhivery' CHECK(carrier_code='delhivery'),
 idempotency_key VARCHAR(220) NOT NULL,request_fingerprint CHAR(64) NOT NULL,status VARCHAR(32) NOT NULL
  CHECK(status IN ('creating','created','tracking','outcome_unknown','failed','delivered_to_warehouse','cancelled','manual_review')),
 provider_order_id VARCHAR(180),provider_shipment_id VARCHAR(180),tracking_code VARCHAR(80),provider_status VARCHAR(80),
 pickup_location VARCHAR(100) NOT NULL,package_weight_kg NUMERIC(10,3) NOT NULL CHECK(package_weight_kg>0 AND package_weight_kg<=1000),
 package_length_cm NUMERIC(10,2) NOT NULL CHECK(package_length_cm>0 AND package_length_cm<=500),
 package_width_cm NUMERIC(10,2) NOT NULL CHECK(package_width_cm>0 AND package_width_cm<=500),
 package_height_cm NUMERIC(10,2) NOT NULL CHECK(package_height_cm>0 AND package_height_cm<=500),
 last_http_status INTEGER,last_error VARCHAR(180),provider_payload_hash CHAR(64),requested_by UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id),UNIQUE(tenant_id,return_request_id,carrier_code),UNIQUE(tenant_id,idempotency_key),UNIQUE(tenant_id,tracking_code),
 FOREIGN KEY(return_request_id,tenant_id) REFERENCES commerce.order_cancellation_requests(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 CONSTRAINT carrier_return_shipment_pickup_location_check CHECK(length(btrim(pickup_location)) BETWEEN 2 AND 100)
);
CREATE INDEX carrier_return_shipments_status_idx ON delivery.carrier_return_shipments(tenant_id,status,updated_at);
CREATE INDEX carrier_return_shipments_request_idx ON delivery.carrier_return_shipments(tenant_id,return_request_id,created_at DESC);
CREATE TABLE delivery.carrier_return_shipment_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,return_shipment_id UUID NOT NULL,
 event_type VARCHAR(60) NOT NULL,from_status VARCHAR(32),to_status VARCHAR(32),provider_status VARCHAR(80),
 provider_event_id VARCHAR(180),payload_hash CHAR(64),actor_user_id UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
 note VARCHAR(500),metadata JSONB NOT NULL DEFAULT '{}'::jsonb,occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,provider_event_id),
 FOREIGN KEY(return_shipment_id,tenant_id) REFERENCES delivery.carrier_return_shipments(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX carrier_return_shipment_events_idx ON delivery.carrier_return_shipment_events(tenant_id,return_shipment_id,occurred_at);
ALTER TABLE delivery.carrier_return_shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery.carrier_return_shipments FORCE ROW LEVEL SECURITY;
CREATE POLICY carrier_return_shipments_tenant_policy ON delivery.carrier_return_shipments
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE delivery.carrier_return_shipment_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery.carrier_return_shipment_events FORCE ROW LEVEL SECURITY;
CREATE POLICY carrier_return_shipment_events_tenant_policy ON delivery.carrier_return_shipment_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION delivery.reject_carrier_return_shipment_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'CARRIER_RETURN_SHIPMENT_EVENT_IMMUTABLE'; END $$;
CREATE TRIGGER carrier_return_shipment_events_immutable BEFORE UPDATE OR DELETE ON delivery.carrier_return_shipment_events
 FOR EACH ROW EXECUTE FUNCTION delivery.reject_carrier_return_shipment_event_mutation();
COMMIT;

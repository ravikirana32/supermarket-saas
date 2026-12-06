BEGIN;
ALTER TABLE delivery.carrier_shipments
 ADD COLUMN provider_order_id VARCHAR(80),
 ADD COLUMN provider_status VARCHAR(40),
 ADD COLUMN courier_name VARCHAR(160),
 ADD COLUMN pickup_requested_at TIMESTAMPTZ;
CREATE UNIQUE INDEX carrier_shipments_provider_order_uq
 ON delivery.carrier_shipments(tenant_id,carrier_code,provider_order_id)
 WHERE provider_order_id IS NOT NULL;
CREATE INDEX carrier_shipments_provider_state_idx
 ON delivery.carrier_shipments(tenant_id,carrier_code,provider_status,updated_at);
COMMIT;

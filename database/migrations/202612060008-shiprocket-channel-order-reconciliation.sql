BEGIN;
ALTER TABLE delivery.carrier_shipments ADD COLUMN provider_channel_order_id VARCHAR(50);
CREATE INDEX carrier_shipments_provider_channel_order_idx ON delivery.carrier_shipments(tenant_id,provider_channel_order_id) WHERE provider_channel_order_id IS NOT NULL;
COMMIT;

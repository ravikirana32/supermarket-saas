BEGIN;
ALTER TABLE delivery.carrier_shipments ADD COLUMN IF NOT EXISTS provider_pickup_id VARCHAR(120);
ALTER TABLE delivery.carrier_shipment_actions ADD COLUMN IF NOT EXISTS provider_action_id VARCHAR(120);
CREATE INDEX IF NOT EXISTS carrier_shipments_pickup_lookup_idx ON delivery.carrier_shipments(tenant_id,provider_pickup_id) WHERE provider_pickup_id IS NOT NULL;
COMMIT;

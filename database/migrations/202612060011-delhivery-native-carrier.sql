BEGIN;
ALTER TABLE delivery.carrier_shipments ADD COLUMN IF NOT EXISTS provider_pickup_id VARCHAR(120);
ALTER TABLE delivery.carrier_shipment_actions ADD COLUMN IF NOT EXISTS provider_action_id VARCHAR(120);
ALTER TABLE delivery.carrier_shipment_actions DROP CONSTRAINT IF EXISTS carrier_shipment_actions_action_code_check;
ALTER TABLE delivery.carrier_shipment_actions ADD CONSTRAINT carrier_shipment_actions_action_code_check CHECK(action_code IN ('shipment_cancel','ndr_reattempt','ndr_return','pickup_request','ndr_edit_details','ndr_defer'));
CREATE INDEX IF NOT EXISTS carrier_shipments_pickup_lookup_idx ON delivery.carrier_shipments(tenant_id,provider_pickup_id) WHERE provider_pickup_id IS NOT NULL;
COMMIT;

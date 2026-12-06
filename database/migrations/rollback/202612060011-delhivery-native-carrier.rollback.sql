BEGIN;
DROP INDEX IF EXISTS delivery.carrier_shipments_pickup_lookup_idx;
ALTER TABLE delivery.carrier_shipments DROP COLUMN IF EXISTS provider_pickup_id;
ALTER TABLE delivery.carrier_shipment_actions DROP COLUMN IF EXISTS provider_action_id;
ALTER TABLE delivery.carrier_shipment_actions DROP CONSTRAINT IF EXISTS carrier_shipment_actions_action_code_check;
ALTER TABLE delivery.carrier_shipment_actions ADD CONSTRAINT carrier_shipment_actions_action_code_check CHECK(action_code IN ('shipment_cancel','ndr_reattempt','ndr_return'));
COMMIT;

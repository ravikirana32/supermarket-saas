BEGIN;
DROP INDEX IF EXISTS delivery.carrier_shipments_pickup_lookup_idx;
ALTER TABLE delivery.carrier_shipments DROP COLUMN IF EXISTS provider_pickup_id;
ALTER TABLE delivery.carrier_shipment_actions DROP COLUMN IF EXISTS provider_action_id;
COMMIT;

BEGIN;
DROP INDEX IF EXISTS delivery.carrier_shipments_provider_channel_order_idx;
ALTER TABLE delivery.carrier_shipments DROP COLUMN IF EXISTS provider_channel_order_id;
COMMIT;

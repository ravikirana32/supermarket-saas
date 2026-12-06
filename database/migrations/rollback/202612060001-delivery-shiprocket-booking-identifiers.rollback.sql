BEGIN;
DROP INDEX IF EXISTS delivery.carrier_shipments_provider_state_idx;
DROP INDEX IF EXISTS delivery.carrier_shipments_provider_order_uq;
ALTER TABLE delivery.carrier_shipments
 DROP COLUMN IF EXISTS pickup_requested_at,
 DROP COLUMN IF EXISTS courier_name,
 DROP COLUMN IF EXISTS provider_status,
 DROP COLUMN IF EXISTS provider_order_id;
COMMIT;

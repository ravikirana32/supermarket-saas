BEGIN;
ALTER TABLE delivery.carrier_shipments DROP CONSTRAINT IF EXISTS carrier_shipment_courier_id_check;
ALTER TABLE delivery.carrier_shipments DROP CONSTRAINT IF EXISTS carrier_shipment_pickup_location_check;
ALTER TABLE delivery.carrier_shipments DROP CONSTRAINT IF EXISTS carrier_shipment_package_dimensions_check;
ALTER TABLE delivery.carrier_shipments DROP COLUMN IF EXISTS courier_id,DROP COLUMN IF EXISTS pickup_location,
 DROP COLUMN IF EXISTS package_height_cm,DROP COLUMN IF EXISTS package_width_cm,DROP COLUMN IF EXISTS package_length_cm,DROP COLUMN IF EXISTS package_weight_kg;
COMMIT;

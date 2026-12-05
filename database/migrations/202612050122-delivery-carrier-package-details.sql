BEGIN;
ALTER TABLE delivery.carrier_shipments
 ADD COLUMN package_weight_kg NUMERIC(10,3),
 ADD COLUMN package_length_cm NUMERIC(10,2),
 ADD COLUMN package_width_cm NUMERIC(10,2),
 ADD COLUMN package_height_cm NUMERIC(10,2),
 ADD COLUMN pickup_location VARCHAR(100),
 ADD COLUMN courier_id INTEGER;
ALTER TABLE delivery.carrier_shipments ADD CONSTRAINT carrier_shipment_package_dimensions_check CHECK(
 (package_weight_kg IS NULL AND package_length_cm IS NULL AND package_width_cm IS NULL AND package_height_cm IS NULL)
 OR (package_weight_kg IS NOT NULL AND package_weight_kg>0 AND package_weight_kg<=1000
 AND package_length_cm IS NOT NULL AND package_length_cm>0 AND package_length_cm<=500
 AND package_width_cm IS NOT NULL AND package_width_cm>0 AND package_width_cm<=500
 AND package_height_cm IS NOT NULL AND package_height_cm>0 AND package_height_cm<=500));
ALTER TABLE delivery.carrier_shipments ADD CONSTRAINT carrier_shipment_pickup_location_check CHECK(pickup_location IS NULL OR length(btrim(pickup_location)) BETWEEN 2 AND 100);
ALTER TABLE delivery.carrier_shipments ADD CONSTRAINT carrier_shipment_courier_id_check CHECK(courier_id IS NULL OR courier_id BETWEEN 1 AND 100000);
COMMIT;

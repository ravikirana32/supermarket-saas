BEGIN;
DROP TRIGGER IF EXISTS carrier_return_shipment_events_immutable ON delivery.carrier_return_shipment_events;
DROP FUNCTION IF EXISTS delivery.reject_carrier_return_shipment_event_mutation();
DROP TABLE IF EXISTS delivery.carrier_return_shipment_events;
DROP TABLE IF EXISTS delivery.carrier_return_shipments;
COMMIT;

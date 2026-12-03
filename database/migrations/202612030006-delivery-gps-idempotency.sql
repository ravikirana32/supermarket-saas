BEGIN;
ALTER TABLE delivery.delivery_location_events ADD COLUMN client_event_key VARCHAR(120);
CREATE UNIQUE INDEX delivery_location_client_event_unique ON delivery.delivery_location_events(tenant_id,delivery_id,client_event_key) WHERE client_event_key IS NOT NULL;
COMMIT;

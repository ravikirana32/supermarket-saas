BEGIN;
ALTER TABLE delivery.carrier_shipments ALTER COLUMN delivery_id DROP NOT NULL;
ALTER TABLE delivery.carrier_shipments ADD COLUMN exchange_fulfilment_id UUID;
ALTER TABLE delivery.carrier_shipments ADD CONSTRAINT carrier_shipments_exchange_fulfilment_fk
 FOREIGN KEY(exchange_fulfilment_id,tenant_id) REFERENCES commerce.order_exchange_replacement_fulfilments(id,tenant_id) ON DELETE RESTRICT;
ALTER TABLE delivery.carrier_shipments ADD CONSTRAINT carrier_shipments_one_source_ck
 CHECK((delivery_id IS NOT NULL) <> (exchange_fulfilment_id IS NOT NULL));
CREATE UNIQUE INDEX carrier_shipments_exchange_unique_idx
 ON delivery.carrier_shipments(tenant_id,exchange_fulfilment_id,carrier_code) WHERE exchange_fulfilment_id IS NOT NULL;
COMMIT;
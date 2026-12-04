BEGIN;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM delivery.carrier_shipments WHERE exchange_fulfilment_id IS NOT NULL) THEN
  RAISE EXCEPTION 'CARRIER_EXCHANGE_SHIPMENTS_EXIST_ROLLBACK_REFUSED';
 END IF;
END $$;
DROP INDEX IF EXISTS delivery.carrier_shipments_exchange_unique_idx;
ALTER TABLE delivery.carrier_shipments DROP CONSTRAINT carrier_shipments_one_source_ck,DROP CONSTRAINT carrier_shipments_exchange_fulfilment_fk,DROP COLUMN exchange_fulfilment_id;
ALTER TABLE delivery.carrier_shipments ALTER COLUMN delivery_id SET NOT NULL;
COMMIT;
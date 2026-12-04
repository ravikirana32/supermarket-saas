BEGIN;
DROP TABLE commerce.order_exchange_replacement_fulfilment_events;
ALTER TABLE commerce.order_exchange_replacement_fulfilments
 DROP CONSTRAINT order_exchange_replacement_fulfilment_tracking_unique,
 DROP CONSTRAINT order_exchange_replacement_fulfilments_status_check,
 DROP COLUMN failure_reason,DROP COLUMN delivered_at,DROP COLUMN dispatched_at,DROP COLUMN carrier_status,DROP COLUMN tracking_code,DROP COLUMN carrier_code;
ALTER TABLE commerce.order_exchange_replacement_fulfilments ADD CONSTRAINT order_exchange_replacement_fulfilments_status_check
 CHECK(status IN ('reserved','dispatching','inventory_issued','manual_review'));
COMMIT;
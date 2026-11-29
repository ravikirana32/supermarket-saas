BEGIN;
DROP TABLE IF EXISTS commerce.order_refund_events;
ALTER TABLE commerce.order_cancellation_requests DROP CONSTRAINT IF EXISTS order_cancellation_refund_fk;
DROP TABLE IF EXISTS commerce.order_refunds;
DROP TABLE IF EXISTS commerce.order_cancellation_requests;
COMMIT;

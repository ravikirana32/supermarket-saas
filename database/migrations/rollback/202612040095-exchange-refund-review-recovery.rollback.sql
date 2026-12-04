BEGIN;
DROP TABLE IF EXISTS commerce.order_exchange_settlement_refund_review_events;
DROP FUNCTION IF EXISTS commerce.reject_exchange_settlement_refund_review_event_mutation();
COMMIT;
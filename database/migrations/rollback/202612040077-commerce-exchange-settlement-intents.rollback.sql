BEGIN;
DROP TRIGGER IF EXISTS order_exchange_settlement_events_immutable ON commerce.order_exchange_settlement_events;
DROP TRIGGER IF EXISTS order_exchange_settlement_identity_immutable ON commerce.order_exchange_settlements;
DROP FUNCTION IF EXISTS commerce.reject_order_exchange_settlement_event_mutation();
DROP FUNCTION IF EXISTS commerce.guard_order_exchange_settlement_identity();
DROP TABLE IF EXISTS commerce.order_exchange_settlement_events;
DROP TABLE IF EXISTS commerce.order_exchange_settlements;
COMMIT;
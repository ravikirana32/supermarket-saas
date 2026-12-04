BEGIN;
DROP TRIGGER IF EXISTS order_exchange_inspection_completions_immutable ON commerce.order_exchange_inspection_completions;
DROP TRIGGER IF EXISTS order_exchange_inspection_lines_immutable ON commerce.order_exchange_inspection_lines;
DROP FUNCTION IF EXISTS commerce.reject_order_exchange_inspection_mutation();
DROP TABLE IF EXISTS commerce.order_exchange_inspection_completions;
DROP TABLE IF EXISTS commerce.order_exchange_inspection_lines;
ALTER TABLE commerce.order_exchange_quotes DROP CONSTRAINT IF EXISTS order_exchange_quotes_status_check;
ALTER TABLE commerce.order_exchange_quotes ADD CONSTRAINT order_exchange_quotes_status_check
 CHECK(status IN ('quoted','accepted','expired','cancelled','rejected','fulfilled'));
COMMIT;

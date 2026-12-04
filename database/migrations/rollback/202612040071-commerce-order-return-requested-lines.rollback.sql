BEGIN;
DROP TRIGGER IF EXISTS order_return_requested_lines_immutable ON commerce.order_return_requested_lines;
DROP FUNCTION IF EXISTS commerce.reject_order_return_requested_line_mutation();
DROP TABLE IF EXISTS commerce.order_return_requested_lines;
COMMIT;
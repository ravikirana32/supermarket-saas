BEGIN;
DROP INDEX IF EXISTS commerce.order_return_requested_lines_legacy_idx;
DROP TRIGGER IF EXISTS order_return_requested_lines_immutable ON commerce.order_return_requested_lines;
DELETE FROM commerce.order_return_requested_lines WHERE legacy_backfill=true;
ALTER TABLE commerce.order_return_requested_lines DROP COLUMN IF EXISTS legacy_backfill;
CREATE TRIGGER order_return_requested_lines_immutable
 BEFORE UPDATE OR DELETE ON commerce.order_return_requested_lines
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_order_return_requested_line_mutation();
COMMIT;
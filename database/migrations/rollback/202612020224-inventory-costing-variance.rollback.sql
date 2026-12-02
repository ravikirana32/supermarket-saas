BEGIN;
DROP TRIGGER IF EXISTS stock_movement_batch_return_landed_cost ON inventory.stock_movements;
DROP FUNCTION IF EXISTS inventory.copy_batch_return_landed_cost_p284();
DROP TRIGGER IF EXISTS stock_movement_nonbatch_return_cost_layer ON inventory.stock_movements;
DROP FUNCTION IF EXISTS inventory.capture_nonbatch_return_cost_layer_p284();
DROP TRIGGER IF EXISTS stock_cost_consumption_apply_adjustments ON inventory.stock_cost_consumptions;
DROP FUNCTION IF EXISTS inventory.allocate_stock_cost_layer_adjustments();
DROP TRIGGER IF EXISTS batch_cost_consumption_apply_adjustments ON inventory.batch_cost_consumptions;
DROP FUNCTION IF EXISTS inventory.allocate_batch_cost_layer_adjustments();
DROP TABLE IF EXISTS inventory.stock_cost_consumption_adjustments;
DROP TABLE IF EXISTS inventory.batch_cost_consumption_adjustments;
DROP TABLE IF EXISTS inventory.cost_layer_adjustments;
DROP TABLE IF EXISTS inventory.cost_adjustment_documents;
DROP TABLE IF EXISTS inventory.opening_cost_documents;
ALTER TABLE finance.supplier_invoice_lines DROP CONSTRAINT IF EXISTS supplier_invoice_line_variance_fields_ck,
 DROP CONSTRAINT IF EXISTS supplier_invoice_line_po_fk,DROP COLUMN IF EXISTS variance_status,DROP COLUMN IF EXISTS variance_minor,
 DROP COLUMN IF EXISTS invoice_unit_price_minor,DROP COLUMN IF EXISTS po_unit_price_minor,DROP COLUMN IF EXISTS matched_quantity,
 DROP COLUMN IF EXISTS purchase_order_line_id;
COMMIT;

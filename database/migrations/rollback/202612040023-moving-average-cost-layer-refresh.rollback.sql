BEGIN;
DROP TRIGGER IF EXISTS moving_average_cost_adjustment_refresh_p404 ON inventory.cost_layer_adjustments;
DROP TRIGGER IF EXISTS moving_average_batch_cost_layer_refresh_p404 ON inventory.batch_cost_layers;
DROP TRIGGER IF EXISTS moving_average_stock_cost_layer_refresh_p404 ON inventory.stock_cost_layers;
DROP FUNCTION IF EXISTS inventory.refresh_moving_average_after_cost_adjustment_p404();
DROP FUNCTION IF EXISTS inventory.refresh_moving_average_after_cost_layer_p404();
DROP FUNCTION IF EXISTS inventory.refresh_moving_average_cost_position_p404(UUID,UUID,UUID,UUID);
COMMIT;

BEGIN;
DROP TRIGGER IF EXISTS moving_average_cost_events_append_only ON inventory.moving_average_cost_events;
DROP FUNCTION IF EXISTS inventory.reject_moving_average_event_mutation_p389();
DROP TRIGGER IF EXISTS zzz_stock_movement_moving_average_cost ON inventory.stock_movements;
DROP FUNCTION IF EXISTS inventory.refresh_moving_average_cost_after_movement_p389();
DROP TABLE IF EXISTS inventory.moving_average_cost_events;
DROP TABLE IF EXISTS inventory.moving_average_cost_balances;
COMMIT;

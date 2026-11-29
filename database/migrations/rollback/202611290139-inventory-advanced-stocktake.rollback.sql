BEGIN;
DROP TRIGGER IF EXISTS stocktake_movement_freeze_guard ON inventory.stock_movements;
DROP FUNCTION IF EXISTS inventory_reporting.enforce_stocktake_movement_freeze();
DROP TABLE IF EXISTS inventory_reporting.stocktake_batch_lines;
ALTER TABLE inventory_reporting.stocktakes
  DROP COLUMN IF EXISTS cancel_reason,
  DROP COLUMN IF EXISTS cancelled_at,
  DROP COLUMN IF EXISTS cancelled_by,
  DROP COLUMN IF EXISTS notes,
  DROP COLUMN IF EXISTS snapshot_at,
  DROP COLUMN IF EXISTS freeze_movements,
  DROP COLUMN IF EXISTS blind_count;
COMMIT;

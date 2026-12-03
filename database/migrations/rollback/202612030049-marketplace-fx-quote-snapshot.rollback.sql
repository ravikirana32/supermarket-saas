BEGIN;
ALTER TABLE marketplace.parent_order_saga_context DROP COLUMN IF EXISTS fx_snapshot;
COMMIT;

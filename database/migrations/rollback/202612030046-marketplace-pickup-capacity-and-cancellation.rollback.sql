BEGIN;
DROP INDEX IF EXISTS commerce.marketplace_pickup_legs_slot_window_idx;
ALTER TABLE commerce.marketplace_pickup_legs DROP CONSTRAINT IF EXISTS marketplace_pickup_legs_slot_window_fk;
ALTER TABLE commerce.marketplace_pickup_legs DROP CONSTRAINT IF EXISTS marketplace_pickup_legs_status_check;
ALTER TABLE commerce.marketplace_pickup_legs ADD CONSTRAINT marketplace_pickup_legs_status_check CHECK(status IN ('scheduled','ready_for_pickup','collected','attention_required'));
ALTER TABLE commerce.marketplace_pickup_legs DROP COLUMN IF EXISTS pickup_slot_window_id;
ALTER TABLE commerce.marketplace_pickup_legs DROP COLUMN IF EXISTS cancelled_at;
ALTER TABLE marketplace.parent_order_pickup_legs DROP CONSTRAINT IF EXISTS parent_order_pickup_legs_slot_window_fk;
ALTER TABLE marketplace.parent_order_pickup_legs DROP CONSTRAINT IF EXISTS parent_order_pickup_legs_status_check;
ALTER TABLE marketplace.parent_order_pickup_legs ADD CONSTRAINT parent_order_pickup_legs_status_check CHECK(status IN ('scheduled','ready_for_pickup','collected','attention_required'));
ALTER TABLE marketplace.parent_order_pickup_legs DROP COLUMN IF EXISTS pickup_slot_window_id;
ALTER TABLE marketplace.parent_order_pickup_legs DROP COLUMN IF EXISTS cancelled_at;
DROP INDEX IF EXISTS marketplace.parent_order_pickup_runs_active_order_unique;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM marketplace.parent_order_pickup_runs GROUP BY parent_order_id,user_id HAVING COUNT(*)>1) THEN
  RAISE EXCEPTION 'MULTIPLE_PICKUP_RUNS_EXIST_FOR_PARENT_ORDER';
 END IF;
END $$;
ALTER TABLE marketplace.parent_order_pickup_runs ADD CONSTRAINT parent_order_pickup_runs_parent_order_id_user_id_key UNIQUE(parent_order_id,user_id);
ALTER TABLE marketplace.parent_order_pickup_runs DROP COLUMN IF EXISTS cancelled_at;
COMMIT;

BEGIN;
DROP INDEX IF EXISTS marketplace.parent_order_delivery_leg_capacity_idx;
ALTER TABLE marketplace.parent_order_delivery_legs DROP CONSTRAINT IF EXISTS parent_order_delivery_leg_capacity_consistency_ck;
ALTER TABLE marketplace.parent_order_delivery_legs DROP COLUMN IF EXISTS capacity_reservation_status,DROP COLUMN IF EXISTS pickup_slot_id;
COMMIT;

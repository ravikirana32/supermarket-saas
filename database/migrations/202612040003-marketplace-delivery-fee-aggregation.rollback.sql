BEGIN;
ALTER TABLE marketplace.parent_order_saga_context DROP COLUMN IF EXISTS delivery_fee_summary;
COMMIT;

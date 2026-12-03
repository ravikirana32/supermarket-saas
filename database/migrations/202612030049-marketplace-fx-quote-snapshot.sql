BEGIN;
ALTER TABLE marketplace.parent_order_saga_context
 ADD COLUMN fx_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb CHECK(jsonb_typeof(fx_snapshot)='object');
COMMIT;

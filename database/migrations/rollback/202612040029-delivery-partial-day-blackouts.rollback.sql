BEGIN;
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM delivery.slot_blackout_dates WHERE starts_at IS NOT NULL OR ends_at IS NOT NULL) THEN
  RAISE EXCEPTION 'Cannot rollback partial-day delivery closures while partial windows exist';
 END IF;
END $$;
DROP INDEX IF EXISTS delivery_slot_blackout_partial_unique;
DROP INDEX IF EXISTS delivery_slot_blackout_full_day_unique;
ALTER TABLE delivery.slot_blackout_dates DROP CONSTRAINT IF EXISTS delivery_slot_blackout_time_window_check;
ALTER TABLE delivery.slot_blackout_dates DROP COLUMN IF EXISTS starts_at,DROP COLUMN IF EXISTS ends_at;
ALTER TABLE delivery.slot_blackout_dates ADD CONSTRAINT slot_blackout_dates_tenant_id_store_id_blackout_date_key UNIQUE(tenant_id,store_id,blackout_date);
COMMIT;

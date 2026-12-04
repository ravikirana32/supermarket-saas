BEGIN;
ALTER TABLE delivery.slot_blackout_dates DROP CONSTRAINT slot_blackout_dates_tenant_id_store_id_blackout_date_key;
ALTER TABLE delivery.slot_blackout_dates ADD COLUMN starts_at TIME,ADD COLUMN ends_at TIME;
ALTER TABLE delivery.slot_blackout_dates ADD CONSTRAINT delivery_slot_blackout_time_window_check
 CHECK((starts_at IS NULL AND ends_at IS NULL) OR (starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at>starts_at));
CREATE UNIQUE INDEX delivery_slot_blackout_full_day_unique ON delivery.slot_blackout_dates(tenant_id,store_id,blackout_date)
 WHERE starts_at IS NULL AND ends_at IS NULL;
CREATE UNIQUE INDEX delivery_slot_blackout_partial_unique ON delivery.slot_blackout_dates(tenant_id,store_id,blackout_date,starts_at,ends_at)
 WHERE starts_at IS NOT NULL AND ends_at IS NOT NULL;
COMMIT;

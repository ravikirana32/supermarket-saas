BEGIN;
DROP TABLE IF EXISTS delivery.driver_shift_reminder_jobs;
ALTER TABLE delivery.driver_availability_windows DROP CONSTRAINT IF EXISTS driver_availability_windows_id_tenant_unique;
COMMIT;

BEGIN;
DROP INDEX IF EXISTS delivery.driver_availability_template_occurrence_idx;
ALTER TABLE delivery.driver_availability_windows DROP COLUMN IF EXISTS template_occurrence_date;
ALTER TABLE delivery.driver_availability_windows DROP COLUMN IF EXISTS template_id;
DROP TABLE IF EXISTS delivery.driver_shift_templates;
COMMIT;

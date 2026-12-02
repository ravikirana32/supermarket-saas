BEGIN;
DROP TABLE IF EXISTS platform.subscription_einvoice_attempts;
DROP INDEX IF EXISTS platform.subscription_einvoice_cancel_worker_idx;
DROP INDEX IF EXISTS platform.subscription_einvoice_submit_worker_idx;
ALTER TABLE platform.subscription_einvoice_submissions
 DROP COLUMN IF EXISTS cancel_last_error_code,DROP COLUMN IF EXISTS cancel_locked_at,DROP COLUMN IF EXISTS cancel_next_attempt_at,
 DROP COLUMN IF EXISTS cancel_attempt_count,DROP COLUMN IF EXISTS cancel_reference,DROP COLUMN IF EXISTS cancelled_at,
 DROP COLUMN IF EXISTS cancel_requested_at,DROP COLUMN IF EXISTS cancel_requested_by,DROP COLUMN IF EXISTS cancel_idempotency_key,
 DROP COLUMN IF EXISTS cancel_reason,DROP COLUMN IF EXISTS cancel_status,DROP COLUMN IF EXISTS submit_last_error_code,
 DROP COLUMN IF EXISTS submit_locked_at,DROP COLUMN IF EXISTS submit_next_attempt_at,DROP COLUMN IF EXISTS submit_attempt_count;
COMMIT;

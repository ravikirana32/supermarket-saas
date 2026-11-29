BEGIN;
DROP INDEX IF EXISTS pos.pos_terminal_idle_lock_idx;
ALTER TABLE pos.terminal_audit_events
  DROP CONSTRAINT terminal_audit_events_event_type_check;
ALTER TABLE pos.terminal_audit_events
  ADD CONSTRAINT terminal_audit_events_event_type_check
  CHECK(event_type IN ('registered','authenticated','revoked','suspended','resumed'));
ALTER TABLE pos.terminals
  DROP COLUMN IF EXISTS remote_wipe_requested_at,
  DROP COLUMN IF EXISTS loss_reported_at,
  DROP COLUMN IF EXISTS idle_locked_at,
  DROP COLUMN IF EXISTS require_open_shift,
  DROP COLUMN IF EXISTS idle_timeout_minutes,
  DROP COLUMN IF EXISTS secret_rotated_at,
  DROP COLUMN IF EXISTS secret_version;
COMMIT;

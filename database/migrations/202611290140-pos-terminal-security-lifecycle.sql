BEGIN;
ALTER TABLE pos.terminals
  ADD COLUMN secret_version INTEGER NOT NULL DEFAULT 1 CHECK(secret_version>=1),
  ADD COLUMN secret_rotated_at TIMESTAMPTZ,
  ADD COLUMN idle_timeout_minutes INTEGER NOT NULL DEFAULT 30 CHECK(idle_timeout_minutes BETWEEN 0 AND 1440),
  ADD COLUMN require_open_shift BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN idle_locked_at TIMESTAMPTZ,
  ADD COLUMN loss_reported_at TIMESTAMPTZ,
  ADD COLUMN remote_wipe_requested_at TIMESTAMPTZ;

ALTER TABLE pos.terminal_audit_events
  DROP CONSTRAINT terminal_audit_events_event_type_check;
ALTER TABLE pos.terminal_audit_events
  ADD CONSTRAINT terminal_audit_events_event_type_check
  CHECK(event_type IN ('registered','authenticated','revoked','suspended','resumed',
    'secret_rotated','policy_updated','idle_locked','idle_unlocked','lost_device_reported'));
CREATE INDEX pos_terminal_idle_lock_idx
  ON pos.terminals(tenant_id,store_id,idle_locked_at) WHERE idle_locked_at IS NOT NULL;
COMMIT;

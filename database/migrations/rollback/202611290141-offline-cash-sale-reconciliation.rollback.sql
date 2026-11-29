BEGIN;
DROP INDEX IF EXISTS sync.terminal_offline_cash_reconcile_idx;
ALTER TABLE sync.terminal_conflicts
  DROP COLUMN IF EXISTS resolution_note,
  DROP COLUMN IF EXISTS resolved_by;
ALTER TABLE sync.terminal_event_inbox
  DROP COLUMN IF EXISTS processing_attempts,
  DROP COLUMN IF EXISTS result_payload,
  DROP COLUMN IF EXISTS result_reference_id;
COMMIT;

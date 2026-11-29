BEGIN;
ALTER TABLE sync.terminal_event_inbox
  ADD COLUMN result_reference_id UUID,
  ADD COLUMN result_payload JSONB,
  ADD COLUMN processing_attempts INTEGER NOT NULL DEFAULT 0 CHECK(processing_attempts>=0);
ALTER TABLE sync.terminal_conflicts
  ADD COLUMN resolved_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  ADD COLUMN resolution_note VARCHAR(500);
CREATE INDEX terminal_offline_cash_reconcile_idx
  ON sync.terminal_event_inbox(tenant_id,terminal_id,terminal_sequence)
  WHERE event_type='pos.offline_cash_sale' AND processing_status IN ('received','review_required');
COMMIT;

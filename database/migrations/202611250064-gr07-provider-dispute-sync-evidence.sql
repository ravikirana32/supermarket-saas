BEGIN;
ALTER TABLE billing.refund_dispute_events
  ADD COLUMN IF NOT EXISTS provider_event_id VARCHAR(180),
  ADD COLUMN IF NOT EXISTS provider_status VARCHAR(32),
  ADD COLUMN IF NOT EXISTS provider_occurred_at TIMESTAMPTZ;
CREATE UNIQUE INDEX IF NOT EXISTS refund_dispute_provider_event_unique
  ON billing.refund_dispute_events(tenant_id,provider_event_id)
  WHERE provider_event_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS refund_dispute_evidence_timeline_idx
  ON billing.refund_dispute_events(tenant_id,dispute_id,occurred_at,id);
INSERT INTO identity.permissions(code,description) VALUES
 ('billing.refund.dispute.sync','Synchronize provider dispute snapshots'),
 ('billing.refund.dispute.evidence','Attach auditable dispute evidence references')
ON CONFLICT(code) DO NOTHING;
COMMIT;

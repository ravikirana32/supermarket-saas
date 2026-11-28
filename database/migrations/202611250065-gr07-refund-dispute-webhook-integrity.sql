BEGIN;
ALTER TABLE billing.refund_dispute_events
  ADD COLUMN IF NOT EXISTS provider_payload_hash CHAR(64);
CREATE INDEX IF NOT EXISTS refund_dispute_provider_event_lookup_idx
  ON billing.refund_dispute_events(tenant_id,provider_event_id)
  WHERE provider_event_id IS NOT NULL;
INSERT INTO identity.permissions(code,description) VALUES
 ('billing.refund.dispute.webhook','Receive authenticated provider dispute webhook events')
ON CONFLICT(code) DO NOTHING;
COMMIT;

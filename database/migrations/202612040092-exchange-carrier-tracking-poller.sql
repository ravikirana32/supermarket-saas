BEGIN;
ALTER TABLE delivery.carrier_shipments
 ADD COLUMN last_tracking_poll_at TIMESTAMPTZ,
 ADD COLUMN next_tracking_poll_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 ADD COLUMN tracking_poll_attempts INTEGER NOT NULL DEFAULT 0 CHECK(tracking_poll_attempts>=0),
 ADD COLUMN tracking_poll_failures INTEGER NOT NULL DEFAULT 0 CHECK(tracking_poll_failures BETWEEN 0 AND 12),
 ADD COLUMN last_tracking_error VARCHAR(120),
 ADD COLUMN tracking_poll_disabled_at TIMESTAMPTZ;
CREATE INDEX carrier_exchange_tracking_due_idx ON delivery.carrier_shipments(tenant_id,next_tracking_poll_at,updated_at)
 WHERE exchange_fulfilment_id IS NOT NULL AND status IN ('created','label_ready','tracking') AND tracking_poll_disabled_at IS NULL;
COMMIT;
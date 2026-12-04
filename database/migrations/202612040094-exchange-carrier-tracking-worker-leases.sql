BEGIN;
ALTER TABLE delivery.carrier_shipments
 ADD COLUMN tracking_poll_lease_owner UUID,
 ADD COLUMN tracking_poll_lease_until TIMESTAMPTZ,
 ADD CONSTRAINT carrier_shipments_tracking_poll_lease_pair_ck
 CHECK((tracking_poll_lease_owner IS NULL)=(tracking_poll_lease_until IS NULL));
DROP INDEX IF EXISTS delivery.carrier_exchange_tracking_due_idx;
CREATE INDEX carrier_exchange_tracking_claim_idx
 ON delivery.carrier_shipments(tenant_id,next_tracking_poll_at,tracking_poll_lease_until,id)
 WHERE exchange_fulfilment_id IS NOT NULL AND status IN ('created','label_ready','tracking') AND tracking_poll_disabled_at IS NULL;
COMMIT;
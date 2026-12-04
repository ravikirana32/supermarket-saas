BEGIN;
DROP INDEX IF EXISTS delivery.carrier_exchange_tracking_claim_idx;
CREATE INDEX carrier_exchange_tracking_due_idx ON delivery.carrier_shipments(tenant_id,next_tracking_poll_at,updated_at)
 WHERE exchange_fulfilment_id IS NOT NULL AND status IN ('created','label_ready','tracking') AND tracking_poll_disabled_at IS NULL;
ALTER TABLE delivery.carrier_shipments DROP CONSTRAINT carrier_shipments_tracking_poll_lease_pair_ck,
 DROP COLUMN tracking_poll_lease_until,DROP COLUMN tracking_poll_lease_owner;
COMMIT;
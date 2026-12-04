BEGIN;
DROP INDEX IF EXISTS delivery.carrier_exchange_booking_recovery_claim_idx;
CREATE INDEX carrier_exchange_booking_recovery_due_idx ON delivery.carrier_shipments(tenant_id,next_attempt_at,updated_at)
 WHERE exchange_fulfilment_id IS NOT NULL AND status IN ('creating','outcome_unknown');
ALTER TABLE delivery.carrier_shipments DROP CONSTRAINT carrier_shipments_recovery_lease_pair_ck,
 DROP COLUMN recovery_lease_until,DROP COLUMN recovery_lease_owner;
COMMIT;
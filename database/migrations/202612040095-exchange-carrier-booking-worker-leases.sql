BEGIN;
ALTER TABLE delivery.carrier_shipments
 ADD COLUMN recovery_lease_owner UUID,
 ADD COLUMN recovery_lease_until TIMESTAMPTZ,
 ADD CONSTRAINT carrier_shipments_recovery_lease_pair_ck
 CHECK((recovery_lease_owner IS NULL)=(recovery_lease_until IS NULL));
DROP INDEX IF EXISTS delivery.carrier_exchange_booking_recovery_due_idx;
CREATE INDEX carrier_exchange_booking_recovery_claim_idx
 ON delivery.carrier_shipments(tenant_id,next_attempt_at,recovery_lease_until,id)
 WHERE exchange_fulfilment_id IS NOT NULL AND status IN ('creating','outcome_unknown');
COMMIT;
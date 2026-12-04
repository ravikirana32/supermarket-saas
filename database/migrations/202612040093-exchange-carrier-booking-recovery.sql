BEGIN;
ALTER TABLE delivery.carrier_shipments DROP CONSTRAINT carrier_shipments_status_check;
ALTER TABLE delivery.carrier_shipments ADD CONSTRAINT carrier_shipments_status_check
 CHECK(status IN ('creating','created','label_ready','tracking','outcome_unknown','failed','manual_review'));
ALTER TABLE delivery.carrier_shipments ADD COLUMN next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE delivery.carrier_shipments ADD COLUMN last_reconciled_at TIMESTAMPTZ;
ALTER TABLE delivery.carrier_shipments ADD COLUMN dead_lettered_at TIMESTAMPTZ;
CREATE INDEX carrier_exchange_booking_recovery_due_idx ON delivery.carrier_shipments(tenant_id,next_attempt_at,updated_at)
 WHERE exchange_fulfilment_id IS NOT NULL AND status IN ('creating','outcome_unknown');
COMMIT;
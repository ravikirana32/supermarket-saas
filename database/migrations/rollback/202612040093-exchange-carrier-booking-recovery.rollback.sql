BEGIN;
DROP INDEX IF EXISTS delivery.carrier_exchange_booking_recovery_due_idx;
ALTER TABLE delivery.carrier_shipments DROP COLUMN dead_lettered_at,DROP COLUMN last_reconciled_at,DROP COLUMN next_attempt_at;
UPDATE delivery.carrier_shipments SET status='failed' WHERE status='manual_review';
ALTER TABLE delivery.carrier_shipments DROP CONSTRAINT carrier_shipments_status_check;
ALTER TABLE delivery.carrier_shipments ADD CONSTRAINT carrier_shipments_status_check
 CHECK(status IN ('creating','created','label_ready','tracking','outcome_unknown','failed'));
COMMIT;
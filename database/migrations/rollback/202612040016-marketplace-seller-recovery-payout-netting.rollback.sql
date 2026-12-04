BEGIN;
DROP INDEX IF EXISTS marketplace.parent_dispute_seller_receivable_payout_idx;
ALTER TABLE marketplace.parent_payment_transfers DROP COLUMN IF EXISTS recovery_offset_minor;
ALTER TABLE marketplace.parent_order_dispute_recoveries DROP COLUMN IF EXISTS reserved_amount_minor;
COMMIT;

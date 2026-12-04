BEGIN;
ALTER TABLE marketplace.parent_order_dispute_recoveries
 ADD COLUMN reserved_amount_minor BIGINT NOT NULL DEFAULT 0
 CHECK(reserved_amount_minor>=0 AND reserved_amount_minor<=shortfall_amount_minor);
ALTER TABLE marketplace.parent_payment_transfers
 ADD COLUMN recovery_offset_minor BIGINT NOT NULL DEFAULT 0 CHECK(recovery_offset_minor>=0);
CREATE INDEX parent_dispute_seller_receivable_payout_idx
 ON marketplace.parent_order_dispute_recoveries(user_id,tenant_id,store_id,currency_code,created_at)
 WHERE status='seller_receivable' AND shortfall_amount_minor>reserved_amount_minor;
COMMIT;

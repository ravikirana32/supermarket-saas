BEGIN;
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM marketplace.parent_payment_seller_reserve_releases WHERE status='confirmed' AND amount_minor=0)
 THEN RAISE EXCEPTION 'P402_ROLLBACK_BLOCKED_NET_ONLY_RELEASES_EXIST'; END IF;
END $$;
DROP POLICY IF EXISTS parent_order_dispute_recovery_events_platform_insert ON marketplace.parent_order_dispute_recovery_events;
DROP POLICY IF EXISTS parent_order_dispute_recoveries_platform_manage ON marketplace.parent_order_dispute_recoveries;
ALTER TABLE marketplace.parent_payment_seller_reserve_releases
 DROP CONSTRAINT IF EXISTS parent_payment_seller_reserve_release_confirmation_ck,
 DROP CONSTRAINT IF EXISTS parent_payment_seller_reserve_release_allocation_ck,
 DROP CONSTRAINT IF EXISTS parent_payment_seller_reserve_release_cash_amount_ck,
 DROP COLUMN IF EXISTS recovery_allocations,
 DROP COLUMN IF EXISTS recovery_offset_minor,
 DROP COLUMN IF EXISTS reserve_amount_minor;
ALTER TABLE marketplace.parent_payment_seller_reserve_releases
 ADD CONSTRAINT parent_payment_seller_reserve_releases_amount_minor_check CHECK(amount_minor>0),
 ADD CONSTRAINT parent_payment_seller_reserve_releases_check CHECK((status='confirmed' AND confirmed_at IS NOT NULL AND provider_transfer_id IS NOT NULL) OR (status<>'confirmed' AND confirmed_at IS NULL));
COMMIT;

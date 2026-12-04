BEGIN;
DO $$
BEGIN
 IF EXISTS(SELECT 1 FROM marketplace.parent_payment_seller_reserve_releases GROUP BY reserve_id HAVING count(*)>1)
 THEN RAISE EXCEPTION 'CANNOT_ROLLBACK_PARTIAL_SELLER_RESERVE_RELEASES_EXIST'; END IF;
 IF EXISTS(SELECT 1 FROM marketplace.parent_payment_seller_reserve_releases r JOIN marketplace.parent_payment_seller_reserves s ON s.id=r.reserve_id WHERE r.reserve_amount_minor<>s.reserve_amount_minor)
 THEN RAISE EXCEPTION 'CANNOT_ROLLBACK_PARTIAL_RELEASE_AMOUNT_SNAPSHOT_EXISTS'; END IF;
 IF EXISTS(SELECT 1 FROM marketplace.parent_payment_seller_reserve_releases WHERE status='cancelled')
 THEN RAISE EXCEPTION 'CANNOT_ROLLBACK_CANCELLED_RELEASE_REQUESTS_EXIST'; END IF;
END $$;
ALTER TABLE marketplace.parent_payment_seller_reserve_releases DROP CONSTRAINT parent_payment_seller_reserve_release_cancelled_ck;
ALTER TABLE marketplace.parent_payment_seller_reserve_releases DROP CONSTRAINT parent_payment_seller_reserve_releases_status_check;
ALTER TABLE marketplace.parent_payment_seller_reserve_releases ADD CONSTRAINT parent_payment_seller_reserve_releases_status_check
 CHECK(status IN ('requested','approved','dispatching','outcome_unknown','pending','confirmed','failed','attention_required'));
ALTER TABLE marketplace.parent_payment_seller_reserve_releases DROP COLUMN cancelled_at,DROP COLUMN cancelled_by,DROP COLUMN cancellation_reason;
ALTER TABLE marketplace.parent_payment_seller_reserve_releases ADD CONSTRAINT parent_payment_seller_reserve_releases_reserve_id_key UNIQUE(reserve_id);
DROP INDEX marketplace.parent_payment_seller_reserve_releases_reserve_status_idx;
DROP POLICY parent_payment_seller_reserves_platform_manage ON marketplace.parent_payment_seller_reserves;
DROP POLICY parent_payment_seller_reserve_events_platform_insert ON marketplace.parent_payment_seller_reserve_events;
ALTER TABLE marketplace.parent_payment_seller_reserves DROP CONSTRAINT parent_payment_seller_reserve_release_balance_ck;
ALTER TABLE marketplace.parent_payment_seller_reserves DROP COLUMN released_amount_minor,DROP COLUMN pending_release_amount_minor;
COMMIT;

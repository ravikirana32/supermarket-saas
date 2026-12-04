BEGIN;
ALTER TABLE marketplace.parent_order_delivery_legs ADD COLUMN pickup_slot_id UUID,ADD COLUMN capacity_reservation_status VARCHAR(20) NOT NULL DEFAULT 'not_required' CHECK(capacity_reservation_status IN ('reserved','not_required','consumed','released'));
UPDATE marketplace.parent_order_delivery_legs l SET pickup_slot_id=d.slot_id,capacity_reservation_status=CASE WHEN d.slot_id IS NULL THEN 'not_required' WHEN l.leg_status='delivered' THEN 'consumed' ELSE 'reserved' END
 FROM delivery.deliveries d WHERE d.tenant_id=l.tenant_id AND d.store_id=l.store_id AND d.id=l.delivery_id;
ALTER TABLE marketplace.parent_order_delivery_legs ADD CONSTRAINT parent_order_delivery_leg_capacity_consistency_ck CHECK((pickup_slot_id IS NULL AND capacity_reservation_status='not_required') OR (pickup_slot_id IS NOT NULL AND capacity_reservation_status IN ('reserved','consumed','released')));
CREATE INDEX parent_order_delivery_leg_capacity_idx ON marketplace.parent_order_delivery_legs(run_id,user_id,capacity_reservation_status);
COMMIT;

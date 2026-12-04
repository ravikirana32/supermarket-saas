BEGIN;
ALTER TABLE marketplace.parent_order_delivery_legs DROP CONSTRAINT IF EXISTS parent_order_delivery_legs_leg_status_check;
ALTER TABLE marketplace.parent_order_delivery_legs ADD CONSTRAINT parent_order_delivery_legs_leg_status_check CHECK(leg_status IN ('queued','picked_up','in_transit','awaiting_recipient_proof','attention_required','delivered'));
ALTER TABLE marketplace.parent_order_delivery_legs ADD COLUMN proof_confirmed_at TIMESTAMPTZ,ADD COLUMN proof_confirmed_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT;
ALTER TABLE delivery.deliveries ADD COLUMN external_carrier_parent_user_id UUID,ADD COLUMN external_carrier_parent_leg_id UUID;
ALTER TABLE delivery.deliveries ADD CONSTRAINT deliveries_external_parent_link_pair_ck CHECK((external_carrier_parent_user_id IS NULL)=(external_carrier_parent_leg_id IS NULL));
ALTER TABLE marketplace.parent_order_delivery_legs ADD CONSTRAINT parent_order_delivery_legs_id_user_uq UNIQUE(id,user_id);
ALTER TABLE delivery.deliveries ADD CONSTRAINT deliveries_external_parent_leg_fk FOREIGN KEY(external_carrier_parent_leg_id,external_carrier_parent_user_id) REFERENCES marketplace.parent_order_delivery_legs(id,user_id) ON DELETE SET NULL;
CREATE INDEX deliveries_external_parent_leg_idx ON delivery.deliveries(tenant_id,external_carrier_parent_leg_id) WHERE external_carrier_parent_leg_id IS NOT NULL;
UPDATE delivery.deliveries d SET external_carrier_parent_user_id=l.user_id,external_carrier_parent_leg_id=l.id
 FROM marketplace.parent_order_delivery_legs l
 WHERE d.tenant_id=l.tenant_id AND d.id=l.delivery_id AND d.external_carrier_run_id=l.run_id AND d.external_carrier_run_id IS NOT NULL;
COMMIT;

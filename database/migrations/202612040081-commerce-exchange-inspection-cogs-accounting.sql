BEGIN;
ALTER TABLE commerce.order_exchange_inspection_inventory_effects
 ADD COLUMN accounting_status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK(accounting_status IN ('pending','posted','failed','manual_review')),
 ADD COLUMN journal_entry_id UUID,
 ADD COLUMN accounting_error VARCHAR(180),
 ADD COLUMN accounting_posted_at TIMESTAMPTZ;
CREATE INDEX order_exchange_inspection_accounting_queue_idx ON commerce.order_exchange_inspection_inventory_effects(tenant_id,accounting_status,created_at,id);
COMMIT;
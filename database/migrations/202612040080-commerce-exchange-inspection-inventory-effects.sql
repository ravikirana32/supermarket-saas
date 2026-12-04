BEGIN;
ALTER TABLE commerce.order_exchange_inspection_lines ADD CONSTRAINT order_exchange_inspection_lines_id_tenant_unique UNIQUE(id,tenant_id);
CREATE TABLE commerce.order_exchange_inspection_inventory_effects(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,inspection_line_id UUID NOT NULL,
 effect_type VARCHAR(24) NOT NULL CHECK(effect_type IN ('restock_receipt','disposal_accounting')),
 status VARCHAR(16) NOT NULL CHECK(status IN ('pending','processing','posted','failed','manual_review')),
 stock_movement_id UUID,attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),last_error VARCHAR(180),
 last_attempt_at TIMESTAMPTZ,posted_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,inspection_line_id),
 FOREIGN KEY(inspection_line_id,tenant_id) REFERENCES commerce.order_exchange_inspection_lines(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX order_exchange_inspection_inventory_effects_queue_idx ON commerce.order_exchange_inspection_inventory_effects(tenant_id,status,created_at,id);
ALTER TABLE commerce.order_exchange_inspection_inventory_effects ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_inspection_inventory_effects FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_inspection_inventory_effects_tenant_policy ON commerce.order_exchange_inspection_inventory_effects
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;
BEGIN;
CREATE TABLE commerce.order_return_lines(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 request_id UUID NOT NULL,
 order_id UUID NOT NULL,
 order_line_id UUID NOT NULL REFERENCES commerce.order_lines(id) ON DELETE RESTRICT,
 variant_id UUID NOT NULL,
 quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),
 disposition VARCHAR(12) NOT NULL CHECK(disposition IN ('restock','dispose')),
 status VARCHAR(12) NOT NULL DEFAULT 'processing' CHECK(status IN ('processing','restocked','disposed','failed')),
 idempotency_key VARCHAR(120) NOT NULL,
 request_fingerprint CHAR(64) NOT NULL,
 warehouse_id UUID,
 location_id UUID,
 batch_id UUID,
 stock_movement_id UUID,
 note VARCHAR(500) NOT NULL,
 inspected_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 processed_at TIMESTAMPTZ,
 last_error VARCHAR(100),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(request_id,tenant_id) REFERENCES commerce.order_cancellation_requests(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(variant_id,tenant_id) REFERENCES catalogue.product_variants(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(batch_id,tenant_id) REFERENCES inventory.batches(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(id,tenant_id),
 CHECK((disposition='restock' AND warehouse_id IS NOT NULL AND location_id IS NOT NULL)
    OR (disposition='dispose' AND warehouse_id IS NULL AND location_id IS NULL AND batch_id IS NULL))
);
CREATE INDEX order_return_lines_request_idx ON commerce.order_return_lines(tenant_id,request_id,order_line_id,created_at);
ALTER TABLE commerce.order_return_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_return_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY order_return_lines_tenant_policy ON commerce.order_return_lines
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

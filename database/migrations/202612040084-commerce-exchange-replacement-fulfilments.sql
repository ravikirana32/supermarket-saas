BEGIN;
CREATE TABLE commerce.order_exchange_replacement_fulfilments(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,quote_id UUID NOT NULL,order_id UUID NOT NULL,store_id UUID NOT NULL,
 idempotency_key VARCHAR(120) NOT NULL,status VARCHAR(20) NOT NULL CHECK(status IN ('reserved','dispatching','inventory_issued','manual_review')),
 shipping_address_snapshot JSONB NOT NULL,created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 note VARCHAR(500) NOT NULL,inventory_issued_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,quote_id),UNIQUE(tenant_id,idempotency_key),UNIQUE(id,tenant_id),
 FOREIGN KEY(quote_id,tenant_id) REFERENCES commerce.order_exchange_quotes(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT
);
CREATE TABLE commerce.order_exchange_replacement_fulfilment_lines(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,fulfilment_id UUID NOT NULL,replacement_line_id UUID NOT NULL,
 stock_reservation_id UUID NOT NULL,variant_id UUID NOT NULL,warehouse_id UUID NOT NULL,location_id UUID NOT NULL,
 quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),sku VARCHAR(100),product_name VARCHAR(240),
 status VARCHAR(12) NOT NULL CHECK(status IN ('reserved','issued','failed')),stock_movement_id UUID,last_error VARCHAR(180),
 issued_at TIMESTAMPTZ,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,fulfilment_id,replacement_line_id),
 FOREIGN KEY(fulfilment_id,tenant_id) REFERENCES commerce.order_exchange_replacement_fulfilments(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(replacement_line_id,tenant_id) REFERENCES commerce.order_exchange_quote_replacement_lines(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(tenant_id,stock_reservation_id) REFERENCES commerce.order_exchange_replacement_reservations(tenant_id,stock_reservation_id) ON DELETE RESTRICT,
 FOREIGN KEY(stock_reservation_id) REFERENCES inventory.stock_reservations(id) ON DELETE RESTRICT,
 FOREIGN KEY(warehouse_id,tenant_id) REFERENCES store.warehouses(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(location_id,tenant_id) REFERENCES inventory.stock_locations(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX order_exchange_replacement_fulfilment_store_idx ON commerce.order_exchange_replacement_fulfilments(tenant_id,store_id,status,created_at);
ALTER TABLE commerce.order_exchange_replacement_fulfilments ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_replacement_fulfilments FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_replacement_fulfilments_tenant_policy ON commerce.order_exchange_replacement_fulfilments
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.order_exchange_replacement_fulfilment_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_replacement_fulfilment_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_replacement_fulfilment_lines_tenant_policy ON commerce.order_exchange_replacement_fulfilment_lines
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;
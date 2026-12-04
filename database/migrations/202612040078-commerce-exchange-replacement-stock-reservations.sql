BEGIN;
ALTER TABLE commerce.order_exchange_quote_replacement_lines ADD CONSTRAINT order_exchange_quote_replacement_lines_id_tenant_unique UNIQUE(id,tenant_id);
CREATE TABLE commerce.order_exchange_replacement_reservation_requests(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,quote_id UUID NOT NULL,
 idempotency_key VARCHAR(120) NOT NULL,request_fingerprint CHAR(64) NOT NULL,
 status VARCHAR(24) NOT NULL CHECK(status IN ('processing','reserved','failed','compensation_required')),
 last_error VARCHAR(200),created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),completed_at TIMESTAMPTZ,
 UNIQUE(tenant_id,quote_id),UNIQUE(tenant_id,idempotency_key),UNIQUE(id,tenant_id),
 FOREIGN KEY(quote_id,tenant_id) REFERENCES commerce.order_exchange_quotes(id,tenant_id) ON DELETE RESTRICT
);
CREATE TABLE commerce.order_exchange_replacement_reservations(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,request_id UUID NOT NULL,
 replacement_line_id UUID NOT NULL,stock_reservation_id UUID NOT NULL,variant_id UUID NOT NULL,
 warehouse_id UUID NOT NULL,location_id UUID NOT NULL,quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),
 status VARCHAR(12) NOT NULL CHECK(status IN ('active','released')),created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,stock_reservation_id),UNIQUE(tenant_id,request_id,replacement_line_id),
 FOREIGN KEY(request_id,tenant_id) REFERENCES commerce.order_exchange_replacement_reservation_requests(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(replacement_line_id,tenant_id) REFERENCES commerce.order_exchange_quote_replacement_lines(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(stock_reservation_id) REFERENCES inventory.stock_reservations(id) ON DELETE RESTRICT
);
CREATE INDEX order_exchange_replacement_reservations_quote_idx ON commerce.order_exchange_replacement_reservations(tenant_id,request_id,status);
ALTER TABLE commerce.order_exchange_replacement_reservation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_replacement_reservation_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_replacement_reservation_requests_tenant_policy ON commerce.order_exchange_replacement_reservation_requests
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.order_exchange_replacement_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_replacement_reservations FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_replacement_reservations_tenant_policy ON commerce.order_exchange_replacement_reservations
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;
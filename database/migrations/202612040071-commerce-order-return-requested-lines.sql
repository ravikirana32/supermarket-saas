BEGIN;
CREATE TABLE commerce.order_return_requested_lines(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 request_id UUID NOT NULL,
 order_id UUID NOT NULL,
 order_line_id UUID NOT NULL REFERENCES commerce.order_lines(id) ON DELETE RESTRICT,
 quantity NUMERIC(18,3) NOT NULL CHECK(quantity>0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,request_id,order_line_id),
 UNIQUE(id,tenant_id),
 FOREIGN KEY(request_id,tenant_id) REFERENCES commerce.order_cancellation_requests(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX order_return_requested_lines_order_idx ON commerce.order_return_requested_lines(tenant_id,order_id,order_line_id);
ALTER TABLE commerce.order_return_requested_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_return_requested_lines FORCE ROW LEVEL SECURITY;
CREATE POLICY order_return_requested_lines_tenant_policy ON commerce.order_return_requested_lines
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION commerce.reject_order_return_requested_line_mutation() RETURNS trigger
 LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'ORDER_RETURN_REQUESTED_LINE_IMMUTABLE'; END; $$;
CREATE TRIGGER order_return_requested_lines_immutable
 BEFORE UPDATE OR DELETE ON commerce.order_return_requested_lines
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_order_return_requested_line_mutation();
COMMIT;
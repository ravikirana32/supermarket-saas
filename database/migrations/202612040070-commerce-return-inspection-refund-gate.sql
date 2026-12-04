BEGIN;
ALTER TABLE commerce.order_cancellation_requests
 ADD COLUMN approved_refund_amount_minor BIGINT CHECK(approved_refund_amount_minor IS NULL OR approved_refund_amount_minor>=0);
CREATE TABLE commerce.order_return_inspection_completions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 request_id UUID NOT NULL,
 order_id UUID NOT NULL,
 inspected_line_count INTEGER NOT NULL CHECK(inspected_line_count>0),
 inspected_quantity NUMERIC(18,3) NOT NULL CHECK(inspected_quantity>0),
 note VARCHAR(500) NOT NULL CHECK(length(btrim(note))>=8),
 completed_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,request_id),
 FOREIGN KEY(request_id,tenant_id) REFERENCES commerce.order_cancellation_requests(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX order_return_inspection_completions_order_idx ON commerce.order_return_inspection_completions(tenant_id,order_id,completed_at DESC);
ALTER TABLE commerce.order_return_inspection_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_return_inspection_completions FORCE ROW LEVEL SECURITY;
CREATE POLICY order_return_inspection_completions_tenant_policy ON commerce.order_return_inspection_completions
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION commerce.reject_order_return_inspection_completion_mutation() RETURNS trigger
 LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'ORDER_RETURN_INSPECTION_COMPLETION_IMMUTABLE'; END; $$;
CREATE TRIGGER order_return_inspection_completions_immutable
 BEFORE UPDATE OR DELETE ON commerce.order_return_inspection_completions
 FOR EACH ROW EXECUTE FUNCTION commerce.reject_order_return_inspection_completion_mutation();
COMMIT;
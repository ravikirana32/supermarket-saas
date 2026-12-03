BEGIN;
CREATE TABLE marketplace.parent_order_refund_cases(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),parent_order_id UUID NOT NULL,user_id UUID NOT NULL,
 idempotency_key VARCHAR(120) NOT NULL,reason VARCHAR(500) NOT NULL,status VARCHAR(24) NOT NULL DEFAULT 'requested'
 CHECK(status IN ('requested','partially_requested','pending_store_review','partially_approved','refund_pending','partially_refunded','refunded','rejected','attention_required')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 UNIQUE(parent_order_id,idempotency_key)
);
CREATE TABLE marketplace.parent_order_refund_children(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),refund_case_id UUID NOT NULL,parent_order_id UUID NOT NULL,user_id UUID NOT NULL,
 parent_child_id UUID NOT NULL,tenant_id UUID NOT NULL,order_id UUID NOT NULL,cancellation_request_id UUID NOT NULL,
 status VARCHAR(24) NOT NULL DEFAULT 'requested',created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(refund_case_id) REFERENCES marketplace.parent_order_refund_cases(id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_order_id,user_id) REFERENCES marketplace.parent_orders(id,user_id) ON DELETE RESTRICT,
 FOREIGN KEY(parent_child_id) REFERENCES marketplace.parent_order_children(id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(cancellation_request_id) REFERENCES commerce.order_cancellation_requests(id) ON DELETE RESTRICT,
 UNIQUE(refund_case_id,parent_child_id)
);
ALTER TABLE marketplace.parent_order_refund_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_order_refund_cases FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_parent_refund_case_user_isolation ON marketplace.parent_order_refund_cases
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
ALTER TABLE marketplace.parent_order_refund_children ENABLE ROW LEVEL SECURITY;
ALTER TABLE marketplace.parent_order_refund_children FORCE ROW LEVEL SECURITY;
CREATE POLICY marketplace_parent_refund_children_user_isolation ON marketplace.parent_order_refund_children
 USING(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid)
 WITH CHECK(user_id=NULLIF(current_setting('app.user_id',true),'')::uuid);
CREATE INDEX marketplace_parent_refund_case_status_idx ON marketplace.parent_order_refund_cases(parent_order_id,status,updated_at);
COMMIT;
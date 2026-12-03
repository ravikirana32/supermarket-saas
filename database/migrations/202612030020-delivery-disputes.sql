BEGIN;
CREATE TABLE delivery.delivery_disputes(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,
 order_id UUID NOT NULL,delivery_id UUID NOT NULL,customer_id UUID NOT NULL,
 category VARCHAR(32) NOT NULL CHECK(category IN ('not_received','damaged','missing_items','wrong_recipient','late_delivery','other')),
 description VARCHAR(1200) NOT NULL,status VARCHAR(16) NOT NULL DEFAULT 'open'
  CHECK(status IN ('open','in_review','resolved','rejected')),
 resolution_note VARCHAR(1200),reviewed_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 idempotency_key VARCHAR(120) NOT NULL,payload_hash CHAR(64) NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(delivery_id,tenant_id) REFERENCES delivery.deliveries(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,customer_id,idempotency_key),UNIQUE(id,tenant_id)
);
CREATE INDEX delivery_disputes_store_status_idx ON delivery.delivery_disputes(tenant_id,store_id,status,created_at DESC);
CREATE INDEX delivery_disputes_order_idx ON delivery.delivery_disputes(tenant_id,order_id,created_at DESC);
ALTER TABLE delivery.delivery_disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery.delivery_disputes FORCE ROW LEVEL SECURITY;
CREATE POLICY delivery_disputes_tenant_isolation ON delivery.delivery_disputes
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;
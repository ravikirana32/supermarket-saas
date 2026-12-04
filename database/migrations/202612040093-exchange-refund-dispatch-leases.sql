BEGIN;
CREATE TABLE commerce.order_exchange_settlement_refund_dispatch_leases(
 tenant_id UUID NOT NULL,settlement_id UUID NOT NULL,lease_token UUID NOT NULL,owner_user_id UUID NOT NULL,
 lease_expires_at TIMESTAMPTZ NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(tenant_id,settlement_id),UNIQUE(tenant_id,lease_token),
 FOREIGN KEY(settlement_id,tenant_id) REFERENCES commerce.order_exchange_settlements(id,tenant_id) ON DELETE RESTRICT
);
ALTER TABLE commerce.order_exchange_settlement_refund_dispatch_leases ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_exchange_settlement_refund_dispatch_leases FORCE ROW LEVEL SECURITY;
CREATE POLICY order_exchange_settlement_refund_dispatch_leases_tenant_policy
 ON commerce.order_exchange_settlement_refund_dispatch_leases
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE INDEX order_exchange_refund_dispatch_lease_expiry_idx
 ON commerce.order_exchange_settlement_refund_dispatch_leases(lease_expires_at,tenant_id,settlement_id);
COMMIT;
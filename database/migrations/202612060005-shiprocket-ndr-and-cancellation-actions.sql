BEGIN;
CREATE TABLE delivery.carrier_shipment_actions(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,carrier_shipment_id UUID NOT NULL REFERENCES delivery.carrier_shipments(id) ON DELETE RESTRICT,
 action_code VARCHAR(40) NOT NULL CHECK(action_code IN ('shipment_cancel','ndr_reattempt','ndr_return')),
 idempotency_key UUID NOT NULL,reason VARCHAR(500) NOT NULL,requested_by UUID NOT NULL REFERENCES identity.users(id),
 status VARCHAR(16) NOT NULL CHECK(status IN ('requested','accepted','failed')),provider_response_hash CHAR(64),last_error VARCHAR(120),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,idempotency_key)
);
CREATE INDEX carrier_shipment_actions_history_idx ON delivery.carrier_shipment_actions(tenant_id,store_id,carrier_shipment_id,created_at DESC);
ALTER TABLE delivery.carrier_shipment_actions ENABLE ROW LEVEL SECURITY;ALTER TABLE delivery.carrier_shipment_actions FORCE ROW LEVEL SECURITY;
CREATE POLICY carrier_shipment_actions_tenant_isolation ON delivery.carrier_shipment_actions USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid) WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

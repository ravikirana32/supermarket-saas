BEGIN;
CREATE TABLE delivery.carrier_shipments(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id UUID NOT NULL,store_id UUID NOT NULL,delivery_id UUID NOT NULL,
 carrier_code VARCHAR(60) NOT NULL,idempotency_key VARCHAR(220) NOT NULL,status VARCHAR(24) NOT NULL
 CHECK(status IN ('creating','created','label_ready','tracking','outcome_unknown','failed')),
 provider_shipment_id VARCHAR(180),tracking_code VARCHAR(80),label_url TEXT,attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts>=0),
 last_http_status INTEGER,last_error VARCHAR(120),provider_payload_hash CHAR(64),requested_by UUID NOT NULL REFERENCES identity.users(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(delivery_id,tenant_id) REFERENCES delivery.deliveries(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,delivery_id,carrier_code),UNIQUE(tenant_id,idempotency_key),UNIQUE(tenant_id,tracking_code)
);
CREATE INDEX carrier_shipments_status_idx ON delivery.carrier_shipments(tenant_id,status,updated_at);
ALTER TABLE delivery.carrier_shipments ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery.carrier_shipments FORCE ROW LEVEL SECURITY;
CREATE POLICY carrier_shipments_tenant_isolation ON delivery.carrier_shipments
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

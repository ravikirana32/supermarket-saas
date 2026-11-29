BEGIN;
CREATE TABLE commerce.order_disputes(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 order_id UUID NOT NULL,
 payment_id UUID NOT NULL,
 store_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 provider_code VARCHAR(60) NOT NULL,
 provider_dispute_id VARCHAR(180) NOT NULL,
 provider_payment_reference VARCHAR(180) NOT NULL,
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 currency_code CHAR(3) NOT NULL,
 reason_code VARCHAR(80) NOT NULL,
 status VARCHAR(24) NOT NULL CHECK(status IN ('open','evidence_submitted','won','lost','closed')),
 evidence_due_at TIMESTAMPTZ,
 opened_at TIMESTAMPTZ NOT NULL,
 last_provider_event_at TIMESTAMPTZ NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(payment_id,tenant_id) REFERENCES commerce.order_payments(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,provider_code,provider_dispute_id),
 UNIQUE(id,tenant_id)
);

CREATE TABLE commerce.order_dispute_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 dispute_id UUID NOT NULL,
 provider_code VARCHAR(60),
 provider_event_id VARCHAR(180),
 event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('provider_snapshot','evidence_added','operator_transition')),
 provider_status VARCHAR(24),
 payload_hash CHAR(64),
 note VARCHAR(500),
 actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(dispute_id,tenant_id) REFERENCES commerce.order_disputes(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,provider_code,provider_event_id)
);

CREATE TABLE commerce.order_dispute_evidence(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 dispute_id UUID NOT NULL,
 evidence_type VARCHAR(32) NOT NULL CHECK(evidence_type IN ('receipt','delivery_proof','customer_communication','product_record','other')),
 title VARCHAR(180) NOT NULL,
 reference_uri VARCHAR(1000) NOT NULL,
 content_hash CHAR(64) NOT NULL,
 note VARCHAR(500) NOT NULL,
 created_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(dispute_id,tenant_id) REFERENCES commerce.order_disputes(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,dispute_id,content_hash)
);

CREATE INDEX order_disputes_store_status_idx ON commerce.order_disputes(tenant_id,store_id,status,evidence_due_at);
CREATE INDEX order_disputes_order_idx ON commerce.order_disputes(tenant_id,order_id,opened_at DESC);
CREATE INDEX order_dispute_events_dispute_idx ON commerce.order_dispute_events(tenant_id,dispute_id,occurred_at);
CREATE INDEX order_dispute_evidence_dispute_idx ON commerce.order_dispute_evidence(tenant_id,dispute_id,created_at);

ALTER TABLE commerce.order_disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_disputes FORCE ROW LEVEL SECURITY;
CREATE POLICY order_disputes_tenant_policy ON commerce.order_disputes
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.order_dispute_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_dispute_events FORCE ROW LEVEL SECURITY;
CREATE POLICY order_dispute_events_tenant_policy ON commerce.order_dispute_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.order_dispute_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_dispute_evidence FORCE ROW LEVEL SECURITY;
CREATE POLICY order_dispute_evidence_tenant_policy ON commerce.order_dispute_evidence
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

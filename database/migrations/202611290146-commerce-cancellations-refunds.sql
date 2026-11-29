BEGIN;
CREATE TABLE commerce.order_cancellation_requests(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 order_id UUID NOT NULL,
 customer_id UUID NOT NULL,
 store_id UUID NOT NULL,
 request_type VARCHAR(16) NOT NULL CHECK(request_type IN ('cancellation','return')),
 reason VARCHAR(500) NOT NULL,
 status VARCHAR(24) NOT NULL DEFAULT 'requested' CHECK(status IN
  ('requested','approved','rejected','refund_pending','manual_refund_review','refunded','closed')),
 idempotency_key VARCHAR(120) NOT NULL,
 request_fingerprint CHAR(64) NOT NULL,
 refund_id UUID,
 reviewed_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 reviewed_at TIMESTAMPTZ,
 resolution_note VARCHAR(500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(customer_id,tenant_id) REFERENCES commerce.customers(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(store_id,tenant_id) REFERENCES store.stores(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,order_id,idempotency_key),
 UNIQUE(id,tenant_id)
);

CREATE TABLE commerce.order_refunds(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 order_id UUID NOT NULL,
 cancellation_request_id UUID NOT NULL,
 payment_id UUID,
 method VARCHAR(12) NOT NULL CHECK(method IN ('provider','manual')),
 provider_code VARCHAR(60),
 original_provider_reference VARCHAR(180),
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 currency_code CHAR(3) NOT NULL,
 status VARCHAR(20) NOT NULL CHECK(status IN
  ('pending_dispatch','submitted','outcome_unknown','failed','manual_review','confirmed')),
 idempotency_key VARCHAR(160) NOT NULL,
 provider_refund_reference VARCHAR(180),
 dispatch_attempts INTEGER NOT NULL DEFAULT 0 CHECK(dispatch_attempts>=0),
 last_dispatch_status_code INTEGER,
 last_dispatch_error VARCHAR(80),
 requested_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 confirmed_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(order_id,tenant_id) REFERENCES commerce.orders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(cancellation_request_id,tenant_id) REFERENCES commerce.order_cancellation_requests(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(payment_id,tenant_id) REFERENCES commerce.order_payments(id,tenant_id) ON DELETE RESTRICT,
 CHECK((method='provider' AND provider_code IS NOT NULL AND payment_id IS NOT NULL) OR (method='manual' AND provider_code IS NULL)),
 UNIQUE(tenant_id,idempotency_key),
 UNIQUE(id,tenant_id)
);
ALTER TABLE commerce.order_cancellation_requests
 ADD CONSTRAINT order_cancellation_refund_fk
 FOREIGN KEY(refund_id,tenant_id) REFERENCES commerce.order_refunds(id,tenant_id) ON DELETE RESTRICT;

CREATE TABLE commerce.order_refund_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 refund_id UUID NOT NULL,
 provider_code VARCHAR(60) NOT NULL,
 provider_event_id VARCHAR(180) NOT NULL,
 provider_reference VARCHAR(180) NOT NULL,
 event_type VARCHAR(20) NOT NULL CHECK(event_type IN ('refund_confirmed','refund_failed')),
 payload_hash CHAR(64) NOT NULL,
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(refund_id,tenant_id) REFERENCES commerce.order_refunds(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,provider_code,provider_event_id)
);

CREATE INDEX order_cancellation_requests_store_idx
 ON commerce.order_cancellation_requests(tenant_id,store_id,status,created_at);
CREATE INDEX order_cancellation_requests_customer_idx
 ON commerce.order_cancellation_requests(tenant_id,customer_id,created_at DESC);
CREATE INDEX order_refunds_order_idx
 ON commerce.order_refunds(tenant_id,order_id,created_at DESC);
CREATE INDEX order_refunds_dispatch_idx
 ON commerce.order_refunds(status,created_at) WHERE status IN ('pending_dispatch','outcome_unknown','manual_review');

ALTER TABLE commerce.order_cancellation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_cancellation_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY order_cancellation_requests_tenant_policy ON commerce.order_cancellation_requests
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.order_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_refunds FORCE ROW LEVEL SECURITY;
CREATE POLICY order_refunds_tenant_policy ON commerce.order_refunds
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
ALTER TABLE commerce.order_refund_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_refund_events FORCE ROW LEVEL SECURITY;
CREATE POLICY order_refund_events_tenant_policy ON commerce.order_refund_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

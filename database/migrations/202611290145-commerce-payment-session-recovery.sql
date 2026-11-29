BEGIN;
ALTER TABLE commerce.order_payments
 ADD COLUMN session_attempt INTEGER NOT NULL DEFAULT 0 CHECK(session_attempt>=0),
 ADD COLUMN session_request_started_at TIMESTAMPTZ,
 ADD COLUMN session_retry_after TIMESTAMPTZ,
 ADD COLUMN session_last_error_code VARCHAR(80);

CREATE TABLE commerce.order_payment_session_attempts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE CASCADE,
 payment_id UUID NOT NULL,
 attempt_number INTEGER NOT NULL CHECK(attempt_number>0),
 status VARCHAR(16) NOT NULL CHECK(status IN ('requesting','ready','failed','expired')),
 idempotency_key VARCHAR(180) NOT NULL,
 provider_session_id VARCHAR(200),
 checkout_url TEXT,
 expires_at TIMESTAMPTZ,
 error_code VARCHAR(80),
 started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 completed_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(payment_id,tenant_id) REFERENCES commerce.order_payments(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,payment_id,attempt_number),
 UNIQUE(tenant_id,idempotency_key)
);
CREATE INDEX commerce_orders_pending_online_expiry_idx
 ON commerce.orders(expires_at,id)
 WHERE status='awaiting_payment' AND payment_method='online' AND expires_at IS NOT NULL;
CREATE INDEX order_payment_session_attempts_payment_idx
 ON commerce.order_payment_session_attempts(tenant_id,payment_id,attempt_number DESC);
CREATE INDEX order_payment_session_attempts_status_idx
 ON commerce.order_payment_session_attempts(status,started_at)
 WHERE status='requesting';

ALTER TABLE commerce.order_payment_session_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_payment_session_attempts FORCE ROW LEVEL SECURITY;
CREATE POLICY order_payment_session_attempts_tenant_policy
 ON commerce.order_payment_session_attempts
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

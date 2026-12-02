BEGIN;
ALTER TABLE platform.subscription_payment_attempts
 ADD COLUMN provider_session_id VARCHAR(200), ADD COLUMN checkout_url TEXT, ADD COLUMN session_expires_at TIMESTAMPTZ,
 ADD COLUMN session_created_at TIMESTAMPTZ, ADD COLUMN session_attempt INTEGER NOT NULL DEFAULT 0 CHECK(session_attempt>=0),
 ADD COLUMN session_request_started_at TIMESTAMPTZ, ADD COLUMN session_retry_after TIMESTAMPTZ, ADD COLUMN session_last_error_code VARCHAR(80);
CREATE UNIQUE INDEX subscription_payment_provider_session_uq ON platform.subscription_payment_attempts(provider_code,provider_session_id) WHERE provider_session_id IS NOT NULL;
CREATE INDEX subscription_payment_session_expiry_idx ON platform.subscription_payment_attempts(session_expires_at) WHERE status='pending' AND session_expires_at IS NOT NULL;
CREATE TABLE platform.subscription_payment_session_attempts(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL REFERENCES tenant.tenants(id) ON DELETE RESTRICT,
 payment_attempt_id UUID NOT NULL REFERENCES platform.subscription_payment_attempts(id) ON DELETE RESTRICT,
 attempt_number INTEGER NOT NULL CHECK(attempt_number>0), status VARCHAR(16) NOT NULL CHECK(status IN ('requesting','ready','failed','expired')),
 idempotency_key VARCHAR(200) NOT NULL UNIQUE, provider_session_id VARCHAR(200), checkout_url TEXT, expires_at TIMESTAMPTZ,
 error_code VARCHAR(80), started_at TIMESTAMPTZ NOT NULL DEFAULT now(), completed_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(payment_attempt_id,attempt_number)
);
CREATE INDEX subscription_payment_session_attempts_tenant_idx ON platform.subscription_payment_session_attempts(tenant_id,created_at DESC);
COMMIT;
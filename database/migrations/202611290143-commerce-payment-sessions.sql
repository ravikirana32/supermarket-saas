BEGIN;
ALTER TABLE commerce.order_payments
 ADD COLUMN provider_session_id VARCHAR(200),
 ADD COLUMN checkout_url TEXT,
 ADD COLUMN session_expires_at TIMESTAMPTZ,
 ADD COLUMN session_created_at TIMESTAMPTZ;
CREATE UNIQUE INDEX commerce_order_payment_provider_session_uq
 ON commerce.order_payments(tenant_id,provider_code,provider_session_id)
 WHERE provider_session_id IS NOT NULL;
CREATE INDEX commerce_order_payment_session_expiry_idx
 ON commerce.order_payments(session_expires_at)
 WHERE status='pending' AND session_expires_at IS NOT NULL;
COMMIT;

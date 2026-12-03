BEGIN;
CREATE TABLE commerce.order_payment_reconciliation_checks(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 payment_id UUID NOT NULL,
 provider_session_id VARCHAR(200) NOT NULL,
 status VARCHAR(12) NOT NULL CHECK(status IN ('pending','captured','expired','unknown')),
 provider_reference VARCHAR(180),
 provider_event_id VARCHAR(200),
 checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 next_check_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 attempt_count INTEGER NOT NULL DEFAULT 0 CHECK(attempt_count>=0),
 last_error_code VARCHAR(100),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(payment_id,tenant_id) REFERENCES commerce.order_payments(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,payment_id,provider_session_id),
 CHECK(status<>'captured' OR (provider_reference IS NOT NULL AND provider_event_id IS NOT NULL))
);
CREATE INDEX commerce_order_payment_reconciliation_due_idx
 ON commerce.order_payment_reconciliation_checks(next_check_at,checked_at)
 WHERE status IN ('pending','expired','unknown');
ALTER TABLE commerce.order_payment_reconciliation_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE commerce.order_payment_reconciliation_checks FORCE ROW LEVEL SECURITY;
CREATE POLICY commerce_order_payment_reconciliation_checks_tenant_policy
 ON commerce.order_payment_reconciliation_checks
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

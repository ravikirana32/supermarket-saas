BEGIN;
-- POS bill reservations are released only by the billing lifecycle worker so
-- the bill and all associated tenders are cancelled in one tenant transaction.
CREATE INDEX stock_reservations_pos_bill_expiry_idx
 ON inventory.stock_reservations(tenant_id,expires_at,reference_id)
 WHERE reference_type='bill' AND status='active' AND expires_at IS NOT NULL;

CREATE TABLE billing.pending_payment_recovery_cases (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 bill_id UUID NOT NULL,
 paid_minor BIGINT NOT NULL CHECK(paid_minor>0),
 balance_minor BIGINT NOT NULL CHECK(balance_minor>0),
 status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved','rejected')),
 reason VARCHAR(80) NOT NULL,
 resolution_note TEXT,
 resolved_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 resolved_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(bill_id,tenant_id) REFERENCES billing.bills(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,bill_id),
 UNIQUE(id,tenant_id),
 CHECK((status='open' AND resolved_at IS NULL) OR (status<>'open' AND resolved_at IS NOT NULL))
);
CREATE INDEX pending_payment_recovery_open_idx
 ON billing.pending_payment_recovery_cases(tenant_id,created_at) WHERE status='open';
ALTER TABLE billing.pending_payment_recovery_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.pending_payment_recovery_cases FORCE ROW LEVEL SECURITY;
CREATE POLICY pending_payment_recovery_tenant_isolation
 ON billing.pending_payment_recovery_cases
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('billing.payment.reconcile','Review and resolve pending POS payment recovery cases')
ON CONFLICT(code) DO NOTHING;
COMMIT;

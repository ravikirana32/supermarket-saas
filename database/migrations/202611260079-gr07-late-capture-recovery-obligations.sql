BEGIN;
-- A signed capture received after bill cancellation/reservation expiry is a
-- customer refund liability, not a fulfilled sale. This table deliberately
-- does not mutate tenders, bills, inventory or finance journals.
CREATE TABLE billing.payment_capture_recovery_obligations (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 reconciliation_case_id UUID NOT NULL,
 tender_id UUID NOT NULL,
 bill_id UUID NOT NULL,
 provider_code VARCHAR(60) NOT NULL,
 provider_event_id VARCHAR(160) NOT NULL,
 provider_reference VARCHAR(160) NOT NULL,
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 currency_code CHAR(3) NOT NULL,
 payload_hash CHAR(64) NOT NULL,
 status VARCHAR(24) NOT NULL DEFAULT 'refund_due' CHECK(status IN ('refund_due')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id),
 UNIQUE(tenant_id,reconciliation_case_id),
 UNIQUE(tenant_id,provider_code,provider_event_id),
 FOREIGN KEY(reconciliation_case_id,tenant_id)
  REFERENCES billing.payment_reconciliation_cases(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(tender_id,tenant_id) REFERENCES billing.tenders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(bill_id,tenant_id) REFERENCES billing.bills(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX payment_capture_recovery_obligations_queue_idx
 ON billing.payment_capture_recovery_obligations(tenant_id,created_at DESC);
ALTER TABLE billing.payment_capture_recovery_obligations ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.payment_capture_recovery_obligations FORCE ROW LEVEL SECURITY;
CREATE POLICY payment_capture_recovery_obligations_tenant_isolation
 ON billing.payment_capture_recovery_obligations
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('billing.payment.reconcile','Review and resolve late or inconsistent payment captures')
ON CONFLICT(code) DO NOTHING;
COMMIT;

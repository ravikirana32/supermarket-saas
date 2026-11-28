BEGIN;
CREATE TABLE billing.payment_reconciliation_cases (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 tender_id UUID NOT NULL,
 bill_id UUID NOT NULL,
 provider_code VARCHAR(60) NOT NULL,
 provider_event_id VARCHAR(160) NOT NULL,
 provider_reference VARCHAR(160) NOT NULL,
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0),
 currency_code CHAR(3) NOT NULL,
 payload_hash CHAR(64) NOT NULL,
 reason VARCHAR(80) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved','rejected')),
 resolution_note TEXT,
 resolution_reference VARCHAR(160),
 resolved_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 resolved_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(tender_id,tenant_id) REFERENCES billing.tenders(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(bill_id,tenant_id) REFERENCES billing.bills(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,provider_code,provider_event_id),
 UNIQUE(id,tenant_id),
 CHECK((status='open' AND resolved_at IS NULL) OR (status<>'open' AND resolved_at IS NOT NULL))
);
CREATE INDEX payment_reconciliation_open_idx ON billing.payment_reconciliation_cases(tenant_id,created_at)
 WHERE status='open';
ALTER TABLE billing.payment_reconciliation_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.payment_reconciliation_cases FORCE ROW LEVEL SECURITY;
CREATE POLICY payment_reconciliation_tenant_isolation ON billing.payment_reconciliation_cases
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('billing.payment.reconcile','Review and resolve late or inconsistent payment captures')
ON CONFLICT(code) DO NOTHING;
COMMIT;

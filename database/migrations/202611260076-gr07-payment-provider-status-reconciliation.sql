BEGIN;
CREATE TABLE billing.payment_provider_status_checks (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, tender_id UUID NOT NULL,
 provider_code VARCHAR(60) NOT NULL, status VARCHAR(16) NOT NULL CHECK(status IN ('confirmed','failed','processing','not_found','unknown')),
 provider_reference VARCHAR(160), provider_event_id VARCHAR(160), checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 attempt_count INTEGER NOT NULL DEFAULT 1 CHECK(attempt_count>0), last_error_code VARCHAR(80),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(tender_id,tenant_id) REFERENCES billing.tenders(id,tenant_id) ON DELETE RESTRICT,
 UNIQUE(tenant_id,tender_id), UNIQUE(id,tenant_id),
 CHECK(provider_reference IS NULL OR (length(provider_reference)>0 AND provider_reference !~ '[[:cntrl:]]')),
 CHECK(provider_event_id IS NULL OR (length(provider_event_id)>0 AND provider_event_id !~ '[[:cntrl:]]'))
);
CREATE INDEX payment_provider_status_due_idx ON billing.payment_provider_status_checks(tenant_id,checked_at,status);
ALTER TABLE billing.payment_provider_status_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.payment_provider_status_checks FORCE ROW LEVEL SECURITY;
CREATE POLICY payment_provider_status_tenant_isolation ON billing.payment_provider_status_checks
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
COMMIT;

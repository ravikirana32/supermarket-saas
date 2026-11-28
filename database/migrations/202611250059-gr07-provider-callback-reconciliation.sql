BEGIN;
CREATE TABLE billing.provider_callback_reconciliation_cases (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 owner_type VARCHAR(16) NOT NULL CHECK(owner_type IN ('payment','refund')),
 owner_id UUID NOT NULL,
 provider_code VARCHAR(60) NOT NULL,
 provider_event_id VARCHAR(160) NOT NULL,
 provider_reference VARCHAR(160) NOT NULL,
 event_type VARCHAR(40) NOT NULL,
 payload_hash CHAR(64) NOT NULL,
 reason VARCHAR(100) NOT NULL,
 status VARCHAR(16) NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved','rejected')),
 resolution_note TEXT,
 resolution_reference VARCHAR(160),
 resolved_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 resolved_at TIMESTAMPTZ,
 UNIQUE(tenant_id,provider_code,provider_event_id),
 UNIQUE(id,tenant_id),
 CHECK((status='open' AND resolved_at IS NULL) OR (status<>'open' AND resolved_at IS NOT NULL))
);
CREATE INDEX provider_callback_reconciliation_open_idx
 ON billing.provider_callback_reconciliation_cases(tenant_id,created_at DESC) WHERE status='open';
ALTER TABLE billing.provider_callback_reconciliation_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.provider_callback_reconciliation_cases FORCE ROW LEVEL SECURITY;
CREATE POLICY provider_callback_reconciliation_tenant_isolation
 ON billing.provider_callback_reconciliation_cases
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('billing.provider.reconcile','Review provider callbacks received after payment or refund confirmation')
ON CONFLICT(code) DO NOTHING;
COMMIT;

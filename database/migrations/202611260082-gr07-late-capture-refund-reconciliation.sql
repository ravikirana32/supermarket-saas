BEGIN;
CREATE TABLE billing.late_capture_refund_reconciliation_checks (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 dispatch_id UUID NOT NULL, provider_code VARCHAR(60) NOT NULL,
 lookup_status VARCHAR(24) NOT NULL CHECK(lookup_status IN ('accepted','rejected','processing','not_found','error')),
 provider_reference VARCHAR(180), error_code VARCHAR(100), checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(dispatch_id,tenant_id) REFERENCES billing.late_capture_refund_dispatches(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX late_capture_refund_reconciliation_recent_idx
 ON billing.late_capture_refund_reconciliation_checks(tenant_id,dispatch_id,checked_at DESC);
CREATE OR REPLACE FUNCTION billing.reject_late_capture_refund_reconciliation_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'late_capture_refund_reconciliation_checks_are_append_only'; END $$;
CREATE TRIGGER late_capture_refund_reconciliation_checks_append_only BEFORE UPDATE OR DELETE
 ON billing.late_capture_refund_reconciliation_checks FOR EACH ROW
 EXECUTE FUNCTION billing.reject_late_capture_refund_reconciliation_mutation();
ALTER TABLE billing.late_capture_refund_reconciliation_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.late_capture_refund_reconciliation_checks FORCE ROW LEVEL SECURITY;
CREATE POLICY late_capture_refund_reconciliation_tenant_isolation
 ON billing.late_capture_refund_reconciliation_checks
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('billing.late_capture_refund.reconciliation.read','Read late-capture refund provider reconciliation evidence')
 ON CONFLICT(code) DO NOTHING;
COMMIT;

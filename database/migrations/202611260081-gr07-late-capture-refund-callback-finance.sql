BEGIN;
ALTER TABLE billing.payment_capture_recovery_obligations DROP CONSTRAINT payment_capture_recovery_obligations_status_check;
ALTER TABLE billing.payment_capture_recovery_obligations ADD CONSTRAINT payment_capture_recovery_obligations_status_check
 CHECK(status IN ('refund_due','refund_confirmed','refund_failed'));
CREATE TABLE billing.late_capture_refund_callback_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL, dispatch_id UUID NOT NULL,
 provider_code VARCHAR(60) NOT NULL, provider_event_id VARCHAR(160) NOT NULL,
 provider_reference VARCHAR(180) NOT NULL, event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('confirmed','failed')),
 amount_minor BIGINT NOT NULL CHECK(amount_minor>0), currency_code CHAR(3) NOT NULL,
 payload_hash CHAR(64) NOT NULL, failure_reason VARCHAR(500), received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,provider_code,provider_event_id),
 FOREIGN KEY(dispatch_id,tenant_id) REFERENCES billing.late_capture_refund_dispatches(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX late_capture_refund_callback_dispatch_idx ON billing.late_capture_refund_callback_events(tenant_id,dispatch_id,received_at DESC);
CREATE OR REPLACE FUNCTION billing.reject_late_capture_refund_callback_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'late_capture_refund_callback_events_are_append_only'; END $$;
CREATE TRIGGER late_capture_refund_callback_events_append_only BEFORE UPDATE OR DELETE ON billing.late_capture_refund_callback_events
 FOR EACH ROW EXECUTE FUNCTION billing.reject_late_capture_refund_callback_mutation();
ALTER TABLE billing.late_capture_refund_callback_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.late_capture_refund_callback_events FORCE ROW LEVEL SECURITY;
CREATE POLICY late_capture_refund_callback_events_tenant_isolation ON billing.late_capture_refund_callback_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('billing.late_capture_refund.callback.read','Read late-capture refund callback outcomes') ON CONFLICT(code) DO NOTHING;
COMMIT;

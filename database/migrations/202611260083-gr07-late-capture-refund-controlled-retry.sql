BEGIN;
-- Reuse the obligation's single dispatch aggregate while preserving each attempt
-- in an immutable operator retry ledger and dispatch event history.
CREATE TABLE billing.late_capture_refund_retry_requests (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 dispatch_id UUID NOT NULL, obligation_id UUID NOT NULL, actor_user_id UUID NOT NULL,
 idempotency_key VARCHAR(160) NOT NULL, retry_number INTEGER NOT NULL CHECK(retry_number BETWEEN 2 AND 10),
 reason VARCHAR(500) NOT NULL, previous_provider_reference VARCHAR(180),
 requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(tenant_id,idempotency_key), UNIQUE(tenant_id,dispatch_id,retry_number),
 FOREIGN KEY(dispatch_id,tenant_id) REFERENCES billing.late_capture_refund_dispatches(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(obligation_id,tenant_id) REFERENCES billing.payment_capture_recovery_obligations(id,tenant_id) ON DELETE RESTRICT,
 FOREIGN KEY(actor_user_id) REFERENCES identity.users(id) ON DELETE RESTRICT
);
CREATE INDEX late_capture_refund_retry_history_idx
 ON billing.late_capture_refund_retry_requests(tenant_id,obligation_id,requested_at DESC);
CREATE OR REPLACE FUNCTION billing.reject_late_capture_refund_retry_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'late_capture_refund_retry_requests_are_append_only'; END $$;
CREATE TRIGGER late_capture_refund_retry_requests_append_only BEFORE UPDATE OR DELETE
 ON billing.late_capture_refund_retry_requests FOR EACH ROW EXECUTE FUNCTION billing.reject_late_capture_refund_retry_mutation();
ALTER TABLE billing.late_capture_refund_retry_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.late_capture_refund_retry_requests FORCE ROW LEVEL SECURITY;
CREATE POLICY late_capture_refund_retry_requests_tenant_isolation ON billing.late_capture_refund_retry_requests
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
INSERT INTO identity.permissions(code,description) VALUES
 ('billing.late_capture_refund.retry','Authorize a controlled retry of a definitively failed late-capture refund')
 ON CONFLICT(code) DO NOTHING;
COMMIT;

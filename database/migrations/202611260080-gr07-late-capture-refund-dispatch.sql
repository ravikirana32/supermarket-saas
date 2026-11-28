BEGIN;
-- One provider dispatch instruction per authenticated late-capture liability.
-- Provider acceptance is not confirmation; only a signed provider callback may
-- transition submitted -> confirmed in a later increment.
CREATE TABLE billing.late_capture_refund_dispatches (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 obligation_id UUID NOT NULL,
 provider_code VARCHAR(60) NOT NULL,
 idempotency_key VARCHAR(160) NOT NULL,
 status VARCHAR(24) NOT NULL DEFAULT 'pending'
  CHECK(status IN ('pending','dispatching','submitted','outcome_unknown','rejected','confirmed','failed')),
 provider_reference VARCHAR(180),
 dispatch_attempts INTEGER NOT NULL DEFAULT 0 CHECK(dispatch_attempts BETWEEN 0 AND 10),
 lease_until TIMESTAMPTZ,
 last_error_code VARCHAR(120),
 dispatched_at TIMESTAMPTZ,
 confirmed_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id),
 UNIQUE(tenant_id,obligation_id),
 UNIQUE(tenant_id,idempotency_key),
 FOREIGN KEY(obligation_id,tenant_id)
  REFERENCES billing.payment_capture_recovery_obligations(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX late_capture_refund_dispatch_queue_idx
 ON billing.late_capture_refund_dispatches(tenant_id,status,created_at,id);
CREATE TABLE billing.late_capture_refund_dispatch_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 dispatch_id UUID NOT NULL, event_type VARCHAR(40) NOT NULL,
 http_status INTEGER, provider_reference VARCHAR(180), detail VARCHAR(500),
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(dispatch_id,tenant_id)
  REFERENCES billing.late_capture_refund_dispatches(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX late_capture_refund_dispatch_events_idx
 ON billing.late_capture_refund_dispatch_events(tenant_id,dispatch_id,occurred_at DESC);
CREATE OR REPLACE FUNCTION billing.reject_late_capture_refund_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'late_capture_refund_dispatch_events_are_append_only'; END $$;
CREATE TRIGGER late_capture_refund_dispatch_events_append_only
 BEFORE UPDATE OR DELETE ON billing.late_capture_refund_dispatch_events
 FOR EACH ROW EXECUTE FUNCTION billing.reject_late_capture_refund_event_mutation();
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['late_capture_refund_dispatches','late_capture_refund_dispatch_events'] LOOP
  EXECUTE format('ALTER TABLE billing.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE billing.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY %I ON billing.%I USING (tenant_id=NULLIF(current_setting(''app.tenant_id'',true), '''')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting(''app.tenant_id'',true), '''')::uuid)',t||'_tenant_isolation',t);
 END LOOP;
END $$;
INSERT INTO identity.permissions(code,description) VALUES
 ('billing.late_capture_refund.dispatch','Dispatch provider refunds for authenticated late payment captures')
ON CONFLICT(code) DO NOTHING;
COMMIT;

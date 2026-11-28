BEGIN;
CREATE TABLE billing.payment_reconciliation_case_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 case_type VARCHAR(40) NOT NULL CHECK(case_type IN ('provider_capture','partial_payment_recovery')),
 case_id UUID NOT NULL,
 action VARCHAR(40) NOT NULL CHECK(action IN ('operator_resolution','resume_reservations')),
 outcome VARCHAR(16) NOT NULL CHECK(outcome IN ('resolved','rejected')),
 note TEXT NOT NULL CHECK(length(trim(note))>=5),
 reference VARCHAR(160),
 actor_user_id UUID,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(id,tenant_id)
);
CREATE INDEX payment_reconciliation_case_events_history_idx
 ON billing.payment_reconciliation_case_events(tenant_id,case_type,case_id,created_at DESC);
ALTER TABLE billing.payment_reconciliation_case_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.payment_reconciliation_case_events FORCE ROW LEVEL SECURITY;
CREATE POLICY payment_reconciliation_case_events_tenant_isolation
 ON billing.payment_reconciliation_case_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE OR REPLACE FUNCTION billing.prevent_payment_reconciliation_case_event_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 RAISE EXCEPTION 'payment_reconciliation_case_events_are_append_only';
END $$;
CREATE TRIGGER payment_reconciliation_case_events_append_only
 BEFORE UPDATE OR DELETE ON billing.payment_reconciliation_case_events
 FOR EACH ROW EXECUTE FUNCTION billing.prevent_payment_reconciliation_case_event_mutation();
COMMIT;

BEGIN;
CREATE TABLE finance.chargeback_posting_retry_events(
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id UUID NOT NULL,
 outbox_id UUID NOT NULL REFERENCES finance.chargeback_posting_outbox(id) ON DELETE RESTRICT,
 actor_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
 previous_attempts INTEGER NOT NULL CHECK(previous_attempts BETWEEN 0 AND 10),
 reason VARCHAR(500) NOT NULL CHECK(length(trim(reason)) BETWEEN 8 AND 500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX chargeback_posting_retry_events_history_idx
 ON finance.chargeback_posting_retry_events(tenant_id,outbox_id,created_at DESC,id);
ALTER TABLE finance.chargeback_posting_retry_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance.chargeback_posting_retry_events FORCE ROW LEVEL SECURITY;
CREATE POLICY chargeback_posting_retry_events_tenant_policy
 ON finance.chargeback_posting_retry_events
 USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
 WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION finance.reject_chargeback_posting_retry_event_mutation() RETURNS trigger
 LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'CHARGEBACK_POSTING_RETRY_EVENTS_APPEND_ONLY'; END; $$;
CREATE TRIGGER chargeback_posting_retry_events_immutable
 BEFORE UPDATE OR DELETE ON finance.chargeback_posting_retry_events
 FOR EACH ROW EXECUTE FUNCTION finance.reject_chargeback_posting_retry_event_mutation();
COMMIT;

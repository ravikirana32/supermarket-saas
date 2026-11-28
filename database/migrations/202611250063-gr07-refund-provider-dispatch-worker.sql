BEGIN;
ALTER TABLE billing.refund_retry_jobs
  DROP CONSTRAINT IF EXISTS refund_retry_jobs_status_check;
ALTER TABLE billing.refund_retry_jobs
  ADD CONSTRAINT refund_retry_jobs_status_check CHECK(status IN
    ('scheduled','ready','dispatching','submitted','dispatch_failed','outcome_unknown','cancelled'));
ALTER TABLE billing.refund_retry_jobs
  ADD CONSTRAINT refund_retry_jobs_id_tenant_unique UNIQUE(id,tenant_id);
ALTER TABLE billing.refund_retry_jobs
  ADD COLUMN IF NOT EXISTS dispatch_attempts SMALLINT NOT NULL DEFAULT 0 CHECK(dispatch_attempts BETWEEN 0 AND 10),
  ADD COLUMN IF NOT EXISTS lease_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS provider_reference VARCHAR(180),
  ADD COLUMN IF NOT EXISTS last_dispatch_error VARCHAR(500),
  ADD COLUMN IF NOT EXISTS dispatched_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS refund_retry_dispatch_idx ON billing.refund_retry_jobs(tenant_id,scheduled_at,id)
  WHERE status='ready';

CREATE TABLE billing.refund_retry_dispatch_events (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id UUID NOT NULL,
 retry_job_id UUID NOT NULL, event_type VARCHAR(32) NOT NULL,
 http_status SMALLINT, provider_reference VARCHAR(180), detail VARCHAR(500),
 occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 FOREIGN KEY(retry_job_id,tenant_id) REFERENCES billing.refund_retry_jobs(id,tenant_id) ON DELETE RESTRICT
);
CREATE INDEX refund_retry_dispatch_events_idx ON billing.refund_retry_dispatch_events(tenant_id,retry_job_id,occurred_at);
CREATE OR REPLACE FUNCTION billing.reject_refund_retry_dispatch_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'refund_retry_dispatch_events_are_append_only'; END $$;
CREATE TRIGGER refund_retry_dispatch_events_append_only BEFORE UPDATE OR DELETE ON billing.refund_retry_dispatch_events
 FOR EACH ROW EXECUTE FUNCTION billing.reject_refund_retry_dispatch_event_mutation();
ALTER TABLE billing.refund_retry_dispatch_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE billing.refund_retry_dispatch_events FORCE ROW LEVEL SECURITY;
CREATE POLICY refund_retry_dispatch_events_tenant_isolation ON billing.refund_retry_dispatch_events
 USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
 WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
COMMIT;

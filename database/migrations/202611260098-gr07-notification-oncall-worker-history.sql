BEGIN;

CREATE TABLE IF NOT EXISTS identity.notification_oncall_worker_runs (
  id UUID PRIMARY KEY,
  worker_name VARCHAR(80) NOT NULL,
  status VARCHAR(16) NOT NULL CHECK (status IN ('running','succeeded','failed','interrupted')),
  started_at TIMESTAMPTZ NOT NULL,
  finished_at TIMESTAMPTZ,
  duration_ms BIGINT CHECK (duration_ms IS NULL OR duration_ms >= 0),
  metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((status='running' AND finished_at IS NULL) OR (status<>'running' AND finished_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS notification_oncall_worker_runs_recent_idx
  ON identity.notification_oncall_worker_runs(worker_name,started_at DESC);
CREATE INDEX IF NOT EXISTS notification_oncall_worker_runs_status_idx
  ON identity.notification_oncall_worker_runs(status,started_at DESC);

CREATE TABLE IF NOT EXISTS identity.notification_oncall_worker_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES identity.notification_oncall_worker_runs(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL,
  worker_name VARCHAR(80) NOT NULL,
  batch_number INTEGER NOT NULL CHECK(batch_number > 0),
  status VARCHAR(16) NOT NULL CHECK(status IN ('running','succeeded','failed','interrupted')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  duration_ms BIGINT CHECK(duration_ms IS NULL OR duration_ms >= 0),
  error_code VARCHAR(16),
  error_class VARCHAR(48),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(run_id,batch_number),
  CHECK ((status='running' AND finished_at IS NULL) OR (status<>'running' AND finished_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS notification_oncall_worker_batches_tenant_recent_idx
  ON identity.notification_oncall_worker_batches(tenant_id,started_at DESC);
CREATE INDEX IF NOT EXISTS notification_oncall_worker_batches_run_idx
  ON identity.notification_oncall_worker_batches(run_id,batch_number);

CREATE TABLE IF NOT EXISTS identity.notification_oncall_worker_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES identity.notification_oncall_worker_runs(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL,
  worker_name VARCHAR(80) NOT NULL,
  event_type VARCHAR(48) NOT NULL CHECK(event_type IN ('transaction_retry','transaction_retry_exhausted')),
  attempt INTEGER NOT NULL CHECK(attempt > 0),
  max_attempts INTEGER NOT NULL CHECK(max_attempts > 0),
  sqlstate VARCHAR(16),
  error_class VARCHAR(48),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_oncall_worker_events_tenant_recent_idx
  ON identity.notification_oncall_worker_events(tenant_id,occurred_at DESC);

ALTER TABLE identity.notification_oncall_worker_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.notification_oncall_worker_batches FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_oncall_worker_batches_tenant_policy ON identity.notification_oncall_worker_batches;
CREATE POLICY notification_oncall_worker_batches_tenant_policy ON identity.notification_oncall_worker_batches
  USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

ALTER TABLE identity.notification_oncall_worker_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE identity.notification_oncall_worker_events FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notification_oncall_worker_events_tenant_policy ON identity.notification_oncall_worker_events;
CREATE POLICY notification_oncall_worker_events_tenant_policy ON identity.notification_oncall_worker_events
  USING(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid)
  WITH CHECK(tenant_id=NULLIF(current_setting('app.tenant_id',true),'')::uuid);

COMMIT;

BEGIN;
CREATE TABLE commerce.commerce_worker_failure_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id UUID NOT NULL,
  worker_key VARCHAR(160) NOT NULL,
  failure_scope VARCHAR(40) NOT NULL CHECK (failure_scope IN ('tenant','tenant_enumeration')),
  failure_code VARCHAR(120) NOT NULL,
  failure_class VARCHAR(40) NOT NULL,
  severity VARCHAR(16) NOT NULL CHECK (severity IN ('info','warning','critical')),
  action_required BOOLEAN NOT NULL DEFAULT FALSE,
  occurrences INTEGER NOT NULL CHECK (occurrences > 0),
  error_summary VARCHAR(200),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT commerce_worker_failure_events_poll_scope_code_unique UNIQUE (poll_id,failure_scope,failure_code)
);
CREATE INDEX commerce_worker_failure_events_worker_created_idx
  ON commerce.commerce_worker_failure_events(worker_key,created_at DESC);
CREATE INDEX commerce_worker_failure_events_actionable_idx
  ON commerce.commerce_worker_failure_events(created_at DESC)
  WHERE action_required = TRUE;
REVOKE UPDATE, DELETE, TRUNCATE ON commerce.commerce_worker_failure_events FROM PUBLIC;
COMMIT;

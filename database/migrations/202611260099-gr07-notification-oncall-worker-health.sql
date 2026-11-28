BEGIN;

-- Platform-wide worker liveness metadata. No tenant or operator identifiers are stored.
CREATE TABLE IF NOT EXISTS identity.notification_oncall_worker_heartbeats (
  worker_name VARCHAR(80) PRIMARY KEY,
  run_id UUID REFERENCES identity.notification_oncall_worker_runs(id) ON DELETE SET NULL,
  process_status VARCHAR(16) NOT NULL CHECK (process_status IN ('running','succeeded','failed','interrupted')),
  heartbeat_at TIMESTAMPTZ NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  last_successful_run_at TIMESTAMPTZ,
  heartbeat_interval_seconds INTEGER NOT NULL DEFAULT 15 CHECK (heartbeat_interval_seconds BETWEEN 5 AND 300),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_oncall_worker_heartbeats_freshness_idx
  ON identity.notification_oncall_worker_heartbeats(heartbeat_at DESC);

CREATE TABLE IF NOT EXISTS identity.notification_oncall_worker_health_findings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_name VARCHAR(80) NOT NULL,
  finding_type VARCHAR(32) NOT NULL CHECK (finding_type IN ('no_execution','heartbeat_delayed','heartbeat_stale','last_execution_failed')),
  severity VARCHAR(12) NOT NULL CHECK (severity IN ('warning','critical')),
  status VARCHAR(12) NOT NULL CHECK (status IN ('open','resolved')) DEFAULT 'open',
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ,
  occurrence_count INTEGER NOT NULL DEFAULT 1 CHECK (occurrence_count > 0),
  acknowledged_at TIMESTAMPTZ,
  acknowledged_by_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  acknowledgement_note VARCHAR(500),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  CHECK ((status='open' AND resolved_at IS NULL) OR (status='resolved' AND resolved_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS notification_oncall_worker_health_one_open_finding_idx
  ON identity.notification_oncall_worker_health_findings(worker_name) WHERE status='open';
CREATE INDEX IF NOT EXISTS notification_oncall_worker_health_recent_idx
  ON identity.notification_oncall_worker_health_findings(status,last_seen_at DESC);

-- Health findings are platform operational metadata, not tenant business data.
-- Access is restricted by the platform API permission; no tenant RLS context is involved.

COMMIT;

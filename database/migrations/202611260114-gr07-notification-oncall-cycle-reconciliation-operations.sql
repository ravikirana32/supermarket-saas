BEGIN;

-- P143: controlled scheduled operations and durable run/health history.
CREATE TABLE IF NOT EXISTS identity.notification_oncall_cycle_reconciliation_policy (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  interval_minutes INTEGER NOT NULL DEFAULT 15 CHECK (interval_minutes BETWEEN 5 AND 1440),
  mode TEXT NOT NULL DEFAULT 'dry_run' CHECK (mode IN ('dry_run','apply')),
  apply_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  manual_requested_at TIMESTAMPTZ,
  manual_requested_by UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
  stale_run_minutes INTEGER NOT NULL DEFAULT 60 CHECK (stale_run_minutes BETWEEN 10 AND 10080),
  warning_issue_threshold INTEGER NOT NULL DEFAULT 1 CHECK (warning_issue_threshold BETWEEN 1 AND 100000),
  critical_issue_threshold INTEGER NOT NULL DEFAULT 50 CHECK (critical_issue_threshold BETWEEN 1 AND 100000),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (critical_issue_threshold >= warning_issue_threshold),
  CHECK (NOT apply_enabled OR mode='apply')
);
INSERT INTO identity.notification_oncall_cycle_reconciliation_policy(singleton)
VALUES(TRUE) ON CONFLICT(singleton) DO NOTHING;

CREATE TABLE IF NOT EXISTS identity.notification_oncall_cycle_reconciliation_runs (
  run_id UUID PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('running','succeeded','failed','skipped','stale')),
  mode TEXT NOT NULL CHECK (mode IN ('dry_run','apply')),
  trigger_source TEXT NOT NULL DEFAULT 'scheduler' CHECK (trigger_source IN ('scheduler','manual')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  duration_ms BIGINT,
  health_status TEXT NOT NULL DEFAULT 'unknown' CHECK (health_status IN ('unknown','healthy','warning','critical','failed','stale','disabled')),
  metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  error_code TEXT,
  error_class TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((status='running' AND finished_at IS NULL) OR status<>'running')
);
CREATE INDEX IF NOT EXISTS notification_oncall_cycle_reconcile_runs_recent_idx
  ON identity.notification_oncall_cycle_reconciliation_runs(started_at DESC);
CREATE INDEX IF NOT EXISTS notification_oncall_cycle_reconcile_runs_status_idx
  ON identity.notification_oncall_cycle_reconciliation_runs(status,started_at DESC);

CREATE TABLE IF NOT EXISTS identity.notification_oncall_cycle_reconciliation_operations_audit (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  run_id UUID REFERENCES identity.notification_oncall_cycle_reconciliation_runs(run_id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL CHECK (event_type IN ('run_started','run_succeeded','run_failed','run_skipped','run_marked_stale','policy_blocked_apply','health_warning','health_critical','policy_updated')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notification_oncall_cycle_reconcile_ops_audit_idx
  ON identity.notification_oncall_cycle_reconciliation_operations_audit(occurred_at DESC,id DESC);

CREATE OR REPLACE FUNCTION identity.audit_oncall_cycle_reconciliation_policy_change()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO identity.notification_oncall_cycle_reconciliation_operations_audit(run_id,event_type,details)
  VALUES(NULL,'policy_updated',jsonb_build_object('source',current_user,'before',to_jsonb(OLD),'after',to_jsonb(NEW)));
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_cycle_reconcile_policy_audit_trg
  ON identity.notification_oncall_cycle_reconciliation_policy;
CREATE TRIGGER notification_oncall_cycle_reconcile_policy_audit_trg
AFTER UPDATE ON identity.notification_oncall_cycle_reconciliation_policy
FOR EACH ROW WHEN (OLD IS DISTINCT FROM NEW)
EXECUTE FUNCTION identity.audit_oncall_cycle_reconciliation_policy_change();

CREATE OR REPLACE FUNCTION identity.prevent_oncall_cycle_reconciliation_operations_audit_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'cycle reconciliation operations audit is append-only' USING ERRCODE='55000';
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_cycle_reconcile_ops_audit_immutable_trg
  ON identity.notification_oncall_cycle_reconciliation_operations_audit;
CREATE TRIGGER notification_oncall_cycle_reconcile_ops_audit_immutable_trg
BEFORE UPDATE OR DELETE ON identity.notification_oncall_cycle_reconciliation_operations_audit
FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_cycle_reconciliation_operations_audit_mutation();
DROP TRIGGER IF EXISTS notification_oncall_cycle_reconcile_ops_audit_no_truncate_trg
  ON identity.notification_oncall_cycle_reconciliation_operations_audit;
CREATE TRIGGER notification_oncall_cycle_reconcile_ops_audit_no_truncate_trg
BEFORE TRUNCATE ON identity.notification_oncall_cycle_reconciliation_operations_audit
FOR EACH STATEMENT EXECUTE FUNCTION identity.prevent_oncall_cycle_reconciliation_operations_audit_mutation();
REVOKE UPDATE, DELETE, TRUNCATE ON identity.notification_oncall_cycle_reconciliation_operations_audit FROM PUBLIC;

COMMENT ON TABLE identity.notification_oncall_cycle_reconciliation_policy IS
  'P143 fail-closed schedule, cadence, dry-run/apply gate and integrity-health thresholds for P142 cycle reconciliation.';
COMMENT ON TABLE identity.notification_oncall_cycle_reconciliation_runs IS
  'P143 durable scheduled reconciliation run history, health classification and stale-run detection.';
COMMENT ON TABLE identity.notification_oncall_cycle_reconciliation_operations_audit IS
  'P143 append-only operational audit for scheduled cycle reconciliation runs and health transitions.';

COMMIT;

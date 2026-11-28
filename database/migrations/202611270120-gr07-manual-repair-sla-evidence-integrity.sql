BEGIN;

ALTER TABLE identity.notification_oncall_manual_repair_evidence
  ADD COLUMN IF NOT EXISTS object_key TEXT,
  ADD COLUMN IF NOT EXISTS content_type TEXT,
  ADD COLUMN IF NOT EXISTS size_bytes BIGINT,
  ADD COLUMN IF NOT EXISTS storage_verified_at TIMESTAMPTZ;
ALTER TABLE identity.notification_oncall_manual_repair_evidence
  ADD CONSTRAINT notification_oncall_manual_repair_evidence_storage_ck
  CHECK (
    (object_key IS NULL AND content_type IS NULL AND size_bytes IS NULL AND storage_verified_at IS NULL)
    OR
    (object_key IS NOT NULL AND content_type IN ('application/pdf','image/jpeg','image/png')
      AND size_bytes BETWEEN 1 AND 655360 AND storage_verified_at IS NOT NULL
      AND content_sha256 IS NOT NULL)
  );

CREATE TABLE IF NOT EXISTS identity.notification_oncall_manual_repair_sla_escalations (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  task_id UUID NOT NULL REFERENCES identity.notification_oncall_manual_repair_tasks(id) ON DELETE RESTRICT,
  due_at_snapshot TIMESTAMPTZ NOT NULL,
  escalation_type TEXT NOT NULL DEFAULT 'overdue'
    CHECK (escalation_type IN ('overdue','critical_overdue')),
  priority_snapshot TEXT NOT NULL CHECK (priority_snapshot IN ('low','normal','high','critical')),
  assigned_to UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(task_id,due_at_snapshot,escalation_type)
);
CREATE INDEX IF NOT EXISTS notification_oncall_manual_repair_sla_history_idx
 ON identity.notification_oncall_manual_repair_sla_escalations(task_id,detected_at DESC,id DESC);

ALTER TABLE identity.notification_oncall_manual_repair_events
  DROP CONSTRAINT IF EXISTS notification_oncall_manual_repair_events_event_type_check;
ALTER TABLE identity.notification_oncall_manual_repair_events
  ADD CONSTRAINT notification_oncall_manual_repair_events_event_type_check
  CHECK (event_type IN
   ('created','assigned','reassigned','in_progress','pending_verification','verified','rejected','cancelled','overdue','evidence_added','sla_escalated'));

CREATE OR REPLACE FUNCTION identity.run_oncall_manual_repair_sla_escalations()
RETURNS TABLE(task_id UUID, escalation_id BIGINT, escalation_type TEXT)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  WITH candidates AS (
    SELECT t.id,t.due_at,t.priority,t.assigned_to
    FROM identity.notification_oncall_manual_repair_tasks t
    WHERE t.status IN ('queued','assigned','in_progress','pending_verification')
      AND t.due_at < now()
    ORDER BY t.due_at,t.id
    FOR UPDATE SKIP LOCKED
  ), inserted AS (
    INSERT INTO identity.notification_oncall_manual_repair_sla_escalations
      (task_id,due_at_snapshot,escalation_type,priority_snapshot,assigned_to)
    SELECT c.id,c.due_at,
      CASE WHEN c.priority='critical' THEN 'critical_overdue' ELSE 'overdue' END,
      c.priority,c.assigned_to
    FROM candidates c
    ON CONFLICT(task_id,due_at_snapshot,escalation_type) DO NOTHING
    RETURNING id,task_id,escalation_type
  )
  SELECT i.task_id,i.id,i.escalation_type FROM inserted i;
END;
$$;

CREATE OR REPLACE FUNCTION identity.prevent_oncall_manual_repair_sla_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'manual repair SLA escalation history is append-only' USING ERRCODE='55000';
END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_manual_repair_sla_immutable_trg
 ON identity.notification_oncall_manual_repair_sla_escalations;
CREATE TRIGGER notification_oncall_manual_repair_sla_immutable_trg
BEFORE UPDATE OR DELETE ON identity.notification_oncall_manual_repair_sla_escalations
FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_manual_repair_sla_mutation();
REVOKE UPDATE,DELETE,TRUNCATE ON identity.notification_oncall_manual_repair_sla_escalations FROM PUBLIC;

COMMENT ON TABLE identity.notification_oncall_manual_repair_sla_escalations IS
 'P150 append-only idempotent overdue escalation history; escalation records are queued governance events, not proof of message delivery.';
COMMENT ON FUNCTION identity.run_oncall_manual_repair_sla_escalations() IS
 'P150 bounded concurrent-safe overdue detection; call from the scheduler, repeated calls are idempotent per task due-date snapshot.';

COMMIT;

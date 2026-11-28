BEGIN;

CREATE TABLE IF NOT EXISTS identity.notification_oncall_manual_repair_sla_dispatches (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  escalation_id BIGINT NOT NULL REFERENCES identity.notification_oncall_manual_repair_sla_escalations(id) ON DELETE RESTRICT,
  outbox_id UUID REFERENCES identity.notification_outbox(id) ON DELETE RESTRICT,
  recipient_user_id UUID REFERENCES identity.users(id) ON DELETE RESTRICT,
  channel TEXT CHECK (channel IN ('email','sms')),
  dispatch_status TEXT NOT NULL CHECK (dispatch_status IN ('queued','no_recipient','suppressed')),
  no_recipient_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(escalation_id),
  UNIQUE(outbox_id),
  CHECK (
    (dispatch_status='queued' AND outbox_id IS NOT NULL AND recipient_user_id IS NOT NULL AND channel IS NOT NULL AND no_recipient_reason IS NULL)
    OR
    (dispatch_status IN ('no_recipient','suppressed') AND outbox_id IS NULL AND no_recipient_reason IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS notification_oncall_manual_repair_sla_dispatch_history_idx
 ON identity.notification_oncall_manual_repair_sla_dispatches(created_at DESC,id DESC);

CREATE OR REPLACE FUNCTION identity.run_oncall_manual_repair_sla_notification_dispatch()
RETURNS TABLE(dispatch_id BIGINT, escalation_id BIGINT, outbox_id UUID, dispatch_status TEXT)
LANGUAGE plpgsql
AS $$
DECLARE
  candidate RECORD;
  selected_channel TEXT;
  selected_destination TEXT;
  selected_outbox UUID;
  inserted_dispatch BIGINT;
BEGIN
  FOR candidate IN
    SELECT e.id AS escalation_id,e.task_id,e.escalation_type,e.priority_snapshot,e.due_at_snapshot,
      t.assigned_to AS current_assigned_to,t.status AS task_status,t.summary,u.id AS recipient_user_id,u.email,u.phone
    FROM identity.notification_oncall_manual_repair_sla_escalations e
    JOIN identity.notification_oncall_manual_repair_tasks t ON t.id=e.task_id
    LEFT JOIN identity.users u ON u.id=t.assigned_to AND u.status='active'
    WHERE NOT EXISTS (
      SELECT 1 FROM identity.notification_oncall_manual_repair_sla_dispatches d
      WHERE d.escalation_id=e.id
    )
    ORDER BY e.detected_at,e.id
    FOR UPDATE OF e,t SKIP LOCKED
  LOOP
    IF candidate.task_status NOT IN ('queued','assigned','in_progress','pending_verification') THEN
      INSERT INTO identity.notification_oncall_manual_repair_sla_dispatches
        (escalation_id,recipient_user_id,dispatch_status,no_recipient_reason)
      VALUES(candidate.escalation_id,candidate.recipient_user_id,'suppressed','TASK_NO_LONGER_ACTIVE')
      ON CONFLICT(escalation_id) DO NOTHING
      RETURNING id INTO inserted_dispatch;
      IF inserted_dispatch IS NOT NULL THEN
        dispatch_id:=inserted_dispatch; escalation_id:=candidate.escalation_id;
        outbox_id:=NULL; dispatch_status:='suppressed'; RETURN NEXT;
      END IF;
      inserted_dispatch:=NULL;
      CONTINUE;
    END IF;
    selected_channel := CASE WHEN NULLIF(btrim(candidate.email),'') IS NOT NULL THEN 'email'
      WHEN NULLIF(btrim(candidate.phone),'') IS NOT NULL THEN 'sms' ELSE NULL END;
    selected_destination := CASE WHEN selected_channel='email' THEN candidate.email
      WHEN selected_channel='sms' THEN candidate.phone ELSE NULL END;

    IF selected_channel IS NULL THEN
      INSERT INTO identity.notification_oncall_manual_repair_sla_dispatches
        (escalation_id,recipient_user_id,dispatch_status,no_recipient_reason)
      VALUES(candidate.escalation_id,candidate.recipient_user_id,'no_recipient',
        CASE WHEN candidate.current_assigned_to IS NULL THEN 'TASK_UNASSIGNED'
          WHEN candidate.recipient_user_id IS NULL THEN 'ASSIGNEE_INACTIVE_OR_MISSING'
          ELSE 'ASSIGNEE_HAS_NO_EMAIL_OR_PHONE' END)
      ON CONFLICT(escalation_id) DO NOTHING
      RETURNING id INTO inserted_dispatch;
      IF inserted_dispatch IS NOT NULL THEN
        dispatch_id:=inserted_dispatch; escalation_id:=candidate.escalation_id;
        outbox_id:=NULL; dispatch_status:='no_recipient'; RETURN NEXT;
      END IF;
    ELSE
      INSERT INTO identity.notification_outbox
        (tenant_id,user_id,channel,template_code,destination,payload,status,attempts,max_attempts,
         available_at,idempotency_key)
      VALUES
        (NULL,candidate.recipient_user_id,selected_channel,'manual_repair_sla_overdue',
         selected_destination,
         jsonb_build_object('taskId',candidate.task_id,'summary',candidate.summary,
           'priority',candidate.priority_snapshot,'dueAt',candidate.due_at_snapshot,
           'escalationType',candidate.escalation_type,'escalationId',candidate.escalation_id),
         'pending',0,8,now(),
         'manual-repair-sla:'||candidate.escalation_id::text||':'||selected_channel)
      ON CONFLICT(idempotency_key) WHERE idempotency_key IS NOT NULL DO NOTHING
      RETURNING id INTO selected_outbox;
      IF selected_outbox IS NULL THEN
        SELECT o.id INTO selected_outbox FROM identity.notification_outbox o
        WHERE o.idempotency_key='manual-repair-sla:'||candidate.escalation_id::text||':'||selected_channel;
      END IF;
      INSERT INTO identity.notification_oncall_manual_repair_sla_dispatches
        (escalation_id,outbox_id,recipient_user_id,channel,dispatch_status)
      VALUES(candidate.escalation_id,selected_outbox,candidate.recipient_user_id,selected_channel,'queued')
      ON CONFLICT(escalation_id) DO NOTHING
      RETURNING id INTO inserted_dispatch;
      IF inserted_dispatch IS NOT NULL THEN
        dispatch_id:=inserted_dispatch; escalation_id:=candidate.escalation_id;
        outbox_id:=selected_outbox; dispatch_status:='queued'; RETURN NEXT;
      END IF;
    END IF;
    inserted_dispatch:=NULL; selected_outbox:=NULL;
  END LOOP;
END;
$$;

CREATE TABLE IF NOT EXISTS identity.notification_oncall_manual_repair_sla_ack_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  escalation_id BIGINT NOT NULL REFERENCES identity.notification_oncall_manual_repair_sla_escalations(id) ON DELETE RESTRICT,
  actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL DEFAULT 'acknowledged' CHECK (event_type IN ('acknowledged')),
  note TEXT NOT NULL CHECK (length(btrim(note)) BETWEEN 8 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(escalation_id)
);
CREATE INDEX IF NOT EXISTS notification_oncall_manual_repair_sla_ack_history_idx
 ON identity.notification_oncall_manual_repair_sla_ack_events(actor_user_id,created_at DESC,id DESC);

CREATE OR REPLACE FUNCTION identity.prevent_oncall_manual_repair_sla_ack_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'manual repair SLA acknowledgement history is append-only' USING ERRCODE='55000'; END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_manual_repair_sla_ack_immutable_trg
 ON identity.notification_oncall_manual_repair_sla_ack_events;
CREATE TRIGGER notification_oncall_manual_repair_sla_ack_immutable_trg
BEFORE UPDATE OR DELETE ON identity.notification_oncall_manual_repair_sla_ack_events
FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_manual_repair_sla_ack_mutation();
REVOKE UPDATE,DELETE,TRUNCATE ON identity.notification_oncall_manual_repair_sla_ack_events FROM PUBLIC;

CREATE TABLE IF NOT EXISTS identity.notification_oncall_manual_repair_evidence_lifecycle_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  evidence_id UUID NOT NULL REFERENCES identity.notification_oncall_manual_repair_evidence(id) ON DELETE RESTRICT,
  task_id UUID NOT NULL REFERENCES identity.notification_oncall_manual_repair_tasks(id) ON DELETE RESTRICT,
  actor_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  event_type TEXT NOT NULL CHECK (event_type IN
    ('retention_policy_set','legal_hold_applied','legal_hold_released',
     'metadata_integrity_passed','metadata_integrity_failed')),
  retention_until TIMESTAMPTZ,
  legal_hold BOOLEAN,
  outcome TEXT CHECK (outcome IS NULL OR outcome IN ('passed','failed')),
  note TEXT NOT NULL CHECK (length(btrim(note)) BETWEEN 8 AND 500),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (event_type='retention_policy_set' AND retention_until IS NOT NULL AND legal_hold IS NULL AND outcome IS NULL)
    OR (event_type IN ('legal_hold_applied','legal_hold_released') AND retention_until IS NULL AND legal_hold IS NOT NULL AND outcome IS NULL)
    OR (event_type IN ('metadata_integrity_passed','metadata_integrity_failed') AND retention_until IS NULL AND legal_hold IS NULL AND outcome IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS notification_oncall_manual_repair_evidence_lifecycle_idx
 ON identity.notification_oncall_manual_repair_evidence_lifecycle_events(evidence_id,created_at DESC,id DESC);

CREATE OR REPLACE FUNCTION identity.prevent_oncall_manual_repair_sla_dispatch_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'manual repair SLA dispatch history is append-only' USING ERRCODE='55000'; END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_manual_repair_sla_dispatch_immutable_trg
 ON identity.notification_oncall_manual_repair_sla_dispatches;
CREATE TRIGGER notification_oncall_manual_repair_sla_dispatch_immutable_trg
BEFORE UPDATE OR DELETE ON identity.notification_oncall_manual_repair_sla_dispatches
FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_manual_repair_sla_dispatch_mutation();
REVOKE UPDATE,DELETE,TRUNCATE ON identity.notification_oncall_manual_repair_sla_dispatches FROM PUBLIC;

CREATE OR REPLACE FUNCTION identity.prevent_oncall_manual_repair_evidence_lifecycle_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'manual repair evidence lifecycle history is append-only' USING ERRCODE='55000'; END;
$$;
DROP TRIGGER IF EXISTS notification_oncall_manual_repair_evidence_lifecycle_immutable_trg
 ON identity.notification_oncall_manual_repair_evidence_lifecycle_events;
CREATE TRIGGER notification_oncall_manual_repair_evidence_lifecycle_immutable_trg
BEFORE UPDATE OR DELETE ON identity.notification_oncall_manual_repair_evidence_lifecycle_events
FOR EACH ROW EXECUTE FUNCTION identity.prevent_oncall_manual_repair_evidence_lifecycle_mutation();
REVOKE UPDATE,DELETE,TRUNCATE ON identity.notification_oncall_manual_repair_evidence_lifecycle_events FROM PUBLIC;

COMMENT ON TABLE identity.notification_oncall_manual_repair_sla_ack_events IS
 'P151 append-only acknowledgement ledger; only the current active task assignee may acknowledge an escalation through the API.';
COMMENT ON TABLE identity.notification_oncall_manual_repair_sla_dispatches IS
 'P151 append-only mapping from SLA escalation to notification outbox; queued means enqueued only, provider delivery is read from outbox.';
COMMENT ON FUNCTION identity.run_oncall_manual_repair_sla_notification_dispatch() IS
 'P151 idempotently enqueues email or SMS alerts for active assigned operators; no-recipient outcomes are durably recorded.';
COMMENT ON TABLE identity.notification_oncall_manual_repair_evidence_lifecycle_events IS
 'P151 append-only evidence retention, legal-hold and metadata-integrity governance. Metadata checks do not re-fetch or re-hash stored object bytes.';

COMMIT;

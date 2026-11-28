BEGIN;
ALTER TABLE identity.notification_alert_escalation_policies
  ADD COLUMN IF NOT EXISTS handover_ack_after_minutes INTEGER NOT NULL DEFAULT 15
    CHECK (handover_ack_after_minutes BETWEEN 1 AND 10080),
  ADD COLUMN IF NOT EXISTS handover_re_escalation_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS handover_max_re_escalations INTEGER NOT NULL DEFAULT 1
    CHECK (handover_max_re_escalations BETWEEN 0 AND 5);

CREATE TABLE IF NOT EXISTS identity.notification_alert_handover_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  workflow_id UUID NOT NULL REFERENCES identity.notification_alert_workflows(id) ON DELETE RESTRICT,
  handover_event_id UUID NOT NULL REFERENCES identity.notification_alert_workflow_events(id) ON DELETE RESTRICT,
  from_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  to_user_id UUID NOT NULL REFERENCES identity.users(id) ON DELETE RESTRICT,
  team_role_id UUID NOT NULL REFERENCES identity.roles(id) ON DELETE RESTRICT,
  status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected','superseded')),
  ack_due_at TIMESTAMPTZ NOT NULL,
  overdue_at TIMESTAMPTZ,
  response_note TEXT,
  responded_by UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  responded_at TIMESTAMPTZ,
  re_escalation_count INTEGER NOT NULL DEFAULT 0 CHECK (re_escalation_count BETWEEN 0 AND 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, handover_event_id),
  CHECK ((status IN ('accepted','rejected')) = (responded_at IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS notification_alert_handover_one_pending_idx
 ON identity.notification_alert_handover_receipts(tenant_id,workflow_id)
 WHERE status='pending';
CREATE INDEX IF NOT EXISTS notification_alert_handover_due_idx
 ON identity.notification_alert_handover_receipts(tenant_id,ack_due_at)
 WHERE status='pending';
CREATE INDEX IF NOT EXISTS notification_alert_handover_recipient_idx
 ON identity.notification_alert_handover_receipts(tenant_id,to_user_id,status,ack_due_at);

CREATE TABLE IF NOT EXISTS identity.notification_alert_handover_receipt_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  receipt_id UUID NOT NULL REFERENCES identity.notification_alert_handover_receipts(id) ON DELETE RESTRICT,
  actor_user_id UUID REFERENCES identity.users(id) ON DELETE SET NULL,
  event_type VARCHAR(24) NOT NULL CHECK(event_type IN ('created','accepted','rejected','overdue','re_escalated','superseded')),
  event_key VARCHAR(180) NOT NULL,
  note TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(tenant_id,event_key)
);
CREATE INDEX IF NOT EXISTS notification_alert_handover_receipt_events_tenant_time_idx
 ON identity.notification_alert_handover_receipt_events(tenant_id,occurred_at DESC);

DO $$ DECLARE t TEXT; BEGIN
 FOREACH t IN ARRAY ARRAY['notification_alert_handover_receipts','notification_alert_handover_receipt_events'] LOOP
  EXECUTE format('ALTER TABLE identity.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE identity.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('DROP POLICY IF EXISTS %I ON identity.%I',t||'_tenant_policy',t);
  EXECUTE format('CREATE POLICY %I ON identity.%I USING (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid) WITH CHECK (tenant_id=NULLIF(current_setting(''app.tenant_id'',true),'''')::uuid)',t||'_tenant_policy',t);
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION identity.reject_notification_alert_handover_receipt_event_mutation()
 RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'notification alert handover receipt events are append-only'; END; $$;
DROP TRIGGER IF EXISTS notification_alert_handover_receipt_events_immutable ON identity.notification_alert_handover_receipt_events;
CREATE TRIGGER notification_alert_handover_receipt_events_immutable
 BEFORE UPDATE OR DELETE ON identity.notification_alert_handover_receipt_events
 FOR EACH ROW EXECUTE FUNCTION identity.reject_notification_alert_handover_receipt_event_mutation();
COMMIT;
